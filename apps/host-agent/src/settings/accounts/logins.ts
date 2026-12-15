// Author: RAUSHAN KUMAR CHAUDHARY
import type { LoginSession } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { fromWall, hostTimeZone } from '../../host-time.js';

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Sat Sep 26 09:43:22 2026" → ISO; without a printed offset the time is the host's wall clock in `zone`. */
function fullDate(s: string, zone: string): string | null {
  const m = /(\w{3})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})(?:\s+([+-]\d{4}))?\s+(\d{4})/.exec(s);
  if (!m) return null;
  const mon = MON.indexOf(m[1]!.toLowerCase());
  if (mon < 0) return null;
  const d = m[6] ? new Date(`${m[7]}-${String(mon + 1).padStart(2, '0')}-${m[2]!.padStart(2, '0')}T${m[3]}:${m[4]}:${m[5]}${m[6].slice(0, 3)}:${m[6].slice(3)}`) : fromWall(zone, Number(m[7]), mon + 1, Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Latest login per user from `last -F -w` (newest first). Pure (tested). */
export function parseLast(text: string, zone = 'UTC'): Map<string, { at: string; from: string | null }> {
  const out = new Map<string, { at: string; from: string | null }>();
  for (const line of text.split('\n')) {
    const m = /^(\S+)\s+(\S+)\s+(\S+)?\s*(\w{3} \w{3}\s+\d{1,2} \d{2}:\d{2}:\d{2}(?: [+-]\d{4})? \d{4})/.exec(line);
    if (!m || m[1] === 'reboot' || m[1] === 'wtmp' || m[1] === 'shutdown' || out.has(m[1]!)) continue;
    const at = fullDate(m[4]!, zone);
    if (at) out.set(m[1]!, { at, from: m[3] && !/^\w{3}$/.test(m[3]) && m[3] !== '0.0.0.0' ? m[3] : m[2]! });
  }
  return out;
}

/** `lastlog` / `lastlog2` ("user port from Sat Sep 26 09:43:22 +0000 2026"). Pure (tested). */
export function parseLastlog(text: string, zone = 'UTC'): Map<string, { at: string; from: string | null }> {
  const out = new Map<string, { at: string; from: string | null }>();
  for (const line of text.split('\n').slice(1)) {
    if (/Never logged in|\*\*Never/.test(line)) continue;
    const m = /^(\S+)\s+(\S+)\s+(?:(\S+)\s+)?(\w{3} \w{3}\s+\d{1,2} \d{2}:\d{2}:\d{2}.*)$/.exec(line);
    const at = m ? fullDate(m[4]!, zone) : null;
    if (m && at) out.set(m[1]!, { at, from: m[3] ?? m[2]! });
  }
  return out;
}

/** Most recent login of every user: wtmp (last), wtmpdb, or lastlog. */
export async function lastLogins(): Promise<Map<string, { at: string; from: string | null }>> {
  const zone = await hostTimeZone();
  const r = await hostCmd(['sh', '-c', 'last -F -w 2>/dev/null | head -n 5000 || true'], 20_000);
  const fromLast = parseLast(r.out, zone);
  if (fromLast.size) return fromLast;
  const w = await hostCmd(['sh', '-c', 'command -v wtmpdb >/dev/null && wtmpdb last -F 2>/dev/null | head -n 5000'], 20_000);
  const fromDb = parseLast(w.out, zone);
  if (fromDb.size) return fromDb;
  const l = await hostCmd(['sh', '-c', 'lastlog2 2>/dev/null || lastlog 2>/dev/null'], 20_000);
  return parseLastlog(l.out, zone);
}

/** `who` lines ("root pts/0 2026-09-26 09:43 (192.0.2.2)"). Pure (tested). */
export function parseWho(text: string, zone = 'UTC'): LoginSession[] {
  return text
    .split('\n')
    .map((l) => /^(\S+)\s+(\S+)\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2})(?:\s+\((.*)\))?/.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => {
      const from = m[4] && m[4] !== ':0' ? m[4] : null;
      const line = m[2]!;
      return { user: m[1]!, line, from, kind: line.startsWith('pts/') && from && !/^:\d/.test(from) ? 'ssh' : /^tty\d+$|^console$/.test(line) ? 'console' : /^:\d|seat/.test(line) || m[4]?.startsWith(':') ? 'graphical' : 'other', since: wallIso(m[3]!, zone) };
    });
}

const wallIso = (s: string, zone: string) => {
  const [d, t] = s.split(' ');
  const [y, mo, day] = d!.split('-').map(Number);
  const [h, mi] = t!.split(':').map(Number);
  return fromWall(zone, y!, mo!, day!, h, mi).toISOString();
};

export async function loginSessions(): Promise<LoginSession[]> {
  return parseWho((await hostCmd(['who'])).out, await hostTimeZone());
}
