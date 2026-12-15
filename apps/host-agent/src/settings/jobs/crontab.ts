// Author: RAUSHAN KUMAR CHAUDHARY
import { CRON_MACROS } from '@servix/validation';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { RUNNER, type StoredJob } from './store.js';

const BEGIN = '# BEGIN SERVIX SCHEDULED JOBS - managed in My Server > Settings > Scheduled Jobs; changes here are overwritten';
const END = '# END SERVIX SCHEDULED JOBS';

/** root's crontab (empty when there is none). */
export async function rootCrontab(): Promise<string> {
  const r = await hostCmd(['crontab', '-l']);
  return r.code === 0 ? r.out : '';
}

/** Macros other than @reboot become 5 fields (busybox crond only understands those). */
const cronFields = (s: string) => CRON_MACROS[s.trim()] ?? s.trim();

/** Replace Servix's block in root's crontab with the current jobs; everything else stays. */
export async function syncCrontab(jobs: StoredJob[]): Promise<void> {
  const current = await rootCrontab();
  const outside = current.replace(new RegExp(`\\n?${BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END}\\n?`), '\n').replace(/\n{3,}/g, '\n\n').trim();
  const lines = jobs.map((j) => `${j.enabled ? '' : '#off# '}${cronFields(j.schedule)} ${RUNNER} ${j.id} # ${j.name.replace(/[\n\r%]/g, ' ')}`);
  const next = [outside, jobs.length ? [BEGIN, ...lines, END].join('\n') : ''].filter(Boolean).join('\n\n');
  await hostCmdOk(['crontab', '-'], 30_000, `${next}\n`);
}

/** A crontab line that isn't Servix's: schedule, user (system crontabs) and command. */
export interface ForeignCronLine {
  schedule: string;
  user: string;
  command: string;
  source: string;
}

function parseLines(text: string, source: string, withUser: boolean, defaultUser: string): ForeignCronLine[] {
  const out: ForeignCronLine[] = [];
  let inBlock = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === BEGIN) inBlock = true;
    if (line === END) {
      inBlock = false;
      continue;
    }
    if (inBlock || !line || line.startsWith('#') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)) continue;
    const macro = /^(@\w+)\s+(.*)$/.exec(line);
    const parts = macro ? [macro[1]!, ...macro[2]!.split(/\s+/)] : line.split(/\s+/);
    const n = macro ? 1 : 5;
    if (parts.length < n + (withUser ? 2 : 1)) continue;
    const schedule = parts.slice(0, n).join(' ');
    const user = withUser ? parts[n]! : defaultUser;
    const command = parts.slice(n + (withUser ? 1 : 0)).join(' ');
    out.push({ schedule, user, command, source });
  }
  return out;
}

/** Jobs defined outside Servix: root's own lines, /etc/crontab, /etc/cron.d and other users' crontabs. */
export async function foreignCronLines(): Promise<ForeignCronLine[]> {
  const out = parseLines(await rootCrontab(), 'crontab (root)', false, 'root');
  out.push(...parseLines((await hostRead('/etc/crontab')) ?? '', '/etc/crontab', true, 'root'));
  const d = await hostCmd(['sh', '-c', 'for f in /etc/cron.d/*; do [ -f "$f" ] && { echo "@@ $f"; cat "$f"; }; done']);
  for (const chunk of d.out.split(/^@@ /m).slice(1)) {
    const nl = chunk.indexOf('\n');
    const file = chunk.slice(0, nl).trim();
    // Unraid's /etc/cron.d/root is written in user-crontab format.
    out.push(...parseLines(chunk.slice(nl + 1), file, !/\/root$/.test(file), 'root'));
  }
  const u = await hostCmd(['sh', '-c', 'for f in /var/spool/cron/crontabs/* /var/spool/cron/*; do [ -f "$f" ] && [ "$(basename "$f")" != root ] && { echo "@@ $(basename "$f")"; cat "$f"; }; done']);
  for (const chunk of u.out.split(/^@@ /m).slice(1)) {
    const nl = chunk.indexOf('\n');
    const user = chunk.slice(0, nl).trim();
    out.push(...parseLines(chunk.slice(nl + 1), `crontab (${user})`, false, user));
  }
  return out;
}
