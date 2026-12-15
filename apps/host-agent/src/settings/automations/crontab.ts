// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { SystemCronJob } from '@servix/types';
import { CRON_MACROS, nextCronWall, parseCron } from '@servix/validation';
import { fromWall, wallParts } from '../../host-time.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import type { StoredAutomation } from './store.js';

export const BEGIN_AUTO_CRON = '# BEGIN SERVIX AUTOMATIONS - managed in Settings > Automation; changes here are overwritten';
export const END_AUTO_CRON = '# END SERVIX AUTOMATIONS';

export const BEGIN_LEGACY_CRON = '# BEGIN SERVIX SCHEDULED JOBS - managed in My Server > Settings > Scheduled Jobs; changes here are overwritten';
export const END_LEGACY_CRON = '# END SERVIX SCHEDULED JOBS';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Expand standard macros (except @reboot) to 5-field expressions for compatibility across cron daemons (vixie, cronie, dcron, busybox crond, fcron). */
export function expandCronExpression(expr: string): string {
  const trimmed = expr.trim();
  return CRON_MACROS[trimmed] ?? trimmed;
}

export function stripBlock(crontabText: string, beginMarker: string, endMarker: string): string {
  const re = new RegExp(`\\n?${escapeRegex(beginMarker)}[\\s\\S]*?${escapeRegex(endMarker)}\\n?`, 'g');
  return crontabText.replace(re, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function renderAutomationCronLines(automations: StoredAutomation[], baseDir: string): string[] {
  const runner = `${baseDir}/run`;
  const lines: string[] = [];
  for (const a of automations) {
    if (a.state === 'archived') continue;
    const safeName = a.name.replace(/[\n\r%]/g, ' ');
    if (a.trigger.type === 'cron' && a.trigger.expression) {
      const fields = expandCronExpression(a.trigger.expression);
      const active = a.enabled && a.trigger.enabled;
      lines.push(`${active ? '' : '#off# '}${fields} ${runner} ${a.id} cron # ${safeName}`);
    } else if (a.trigger.type === 'boot') {
      const active = a.enabled && a.trigger.enabled;
      lines.push(`${active ? '' : '#off# '}@reboot ${runner} ${a.id} boot # ${safeName}`);
    }
  }
  return lines;
}

/**
 * Pure renderer producing the reconciled root crontab without touching unrelated entries.
 * When `removeLegacyBlock` is true, strips the legacy Scheduled Jobs block atomically so
 * migrated jobs never fire twice.
 */
export function renderReconciledCrontab(
  currentCrontab: string,
  automations: StoredAutomation[],
  baseDir: string,
  removeLegacyBlock = true,
): { nextCrontab: string; activeCount: number } {
  let outside = stripBlock(currentCrontab, BEGIN_AUTO_CRON, END_AUTO_CRON);
  if (removeLegacyBlock) {
    outside = stripBlock(outside, BEGIN_LEGACY_CRON, END_LEGACY_CRON);
  }
  const lines = renderAutomationCronLines(automations, baseDir);
  const block = lines.length ? [BEGIN_AUTO_CRON, ...lines, END_AUTO_CRON].join('\n') : '';
  const nextCrontab = [outside, block].filter(Boolean).join('\n\n');
  const activeCount = lines.filter((l) => !l.startsWith('#off# ')).length;
  return { nextCrontab: nextCrontab ? `${nextCrontab}\n` : '', activeCount };
}

export async function readRootCrontab(ops: AutomationHostOps = defaultHostOps): Promise<string> {
  const r = await ops.cmd(['crontab', '-l']);
  return r.code === 0 ? r.out : '';
}

export async function syncAutomationCrontab(
  automations: StoredAutomation[],
  opts: { removeLegacyBlock?: boolean } = {},
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ activeCount: number }> {
  const current = await readRootCrontab(ops);
  const { nextCrontab, activeCount } = renderReconciledCrontab(
    current,
    automations,
    ops.baseDir,
    opts.removeLegacyBlock !== false,
  );
  // Only invoke `crontab -` if crontab changed or if we have entries to write (avoids failing on hosts without `crontab` when only manual scripts exist).
  if (nextCrontab.trim() === current.trim()) {
    return { activeCount };
  }
  if (!nextCrontab.trim() && !current.trim()) {
    return { activeCount: 0 };
  }
  await ops.cmdOk(['crontab', '-'], 30_000, nextCrontab || '\n');
  return { activeCount };
}

export interface UnmanagedCronEntry {
  schedule: string;
  user: string;
  command: string;
  source: string;
}

export function parseUnmanagedCronLines(
  text: string,
  source: string,
  withUser: boolean,
  defaultUser: string,
): UnmanagedCronEntry[] {
  const out: UnmanagedCronEntry[] = [];
  let inManaged = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === BEGIN_AUTO_CRON || line === BEGIN_LEGACY_CRON) {
      inManaged = true;
      continue;
    }
    if (line === END_AUTO_CRON || line === END_LEGACY_CRON) {
      inManaged = false;
      continue;
    }
    if (inManaged || !line || line.startsWith('#') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)) continue;
    const macro = /^(@\w+)\s+(.*)$/.exec(line);
    const parts = macro ? [macro[1]!, ...macro[2]!.split(/\s+/)] : line.split(/\s+/);
    const fieldCount = macro ? 1 : 5;
    if (parts.length < fieldCount + (withUser ? 2 : 1)) continue;
    const schedule = parts.slice(0, fieldCount).join(' ');
    const user = withUser ? parts[fieldCount]! : defaultUser;
    const command = parts.slice(fieldCount + (withUser ? 1 : 0)).join(' ');
    out.push({ schedule, user, command, source });
  }
  return out;
}

function nextCronInstant(schedule: string, zone: string): string | null {
  try {
    const parsed = parseCron(schedule);
    if (parsed.reboot) return null;
    const w = wallParts(zone, new Date());
    const n = nextCronWall(parsed, w);
    return n ? fromWall(zone, n.year, n.month, n.day, n.hour, n.minute).toISOString() : null;
  } catch {
    return null;
  }
}

function systemJobName(command: string): string {
  const paths = command
    .split(/\s+/)
    .map((t) => t.replace(/[;)]+$/, ''))
    .filter((t) => t.startsWith('/') && !/^\/(run|dev|proc|sys|tmp)\//.test(t));
  const target = paths[paths.length - 1] ?? command.split(/\s+/)[0] ?? command;
  const base = target.split('/').filter(Boolean).pop() ?? target;
  return base.length > 48 ? `${base.slice(0, 48)}…` : base;
}

/**
 * Discovers external Linux cron entries across standard distro paths
 * (root crontab, /etc/crontab, /etc/cron.d/*, /var/spool/cron/crontabs/*, /var/spool/cron/*).
 * Read-only: Servix never modifies unmanaged external cron entries.
 */
export async function listSystemCronJobs(ops: AutomationHostOps = defaultHostOps): Promise<SystemCronJob[]> {
  const [rootTab, etcCrontab, cronD, spoolTabs, zone] = await Promise.all([
    readRootCrontab(ops),
    ops.read('/etc/crontab'),
    ops.cmd(['sh', '-c', 'for f in /etc/cron.d/*; do [ -f "$f" ] && { echo "@@ $f"; cat "$f"; }; done']),
    ops.cmd([
      'sh',
      '-c',
      'for f in /var/spool/cron/crontabs/* /var/spool/cron/*; do [ -f "$f" ] && [ "$(basename "$f")" != root ] && { echo "@@ $(basename "$f")"; cat "$f"; }; done',
    ]),
    ops.timeZone(),
  ]);

  const entries: UnmanagedCronEntry[] = [];
  entries.push(...parseUnmanagedCronLines(rootTab, 'crontab (root)', false, 'root'));
  entries.push(...parseUnmanagedCronLines(etcCrontab ?? '', '/etc/crontab', true, 'root'));

  for (const chunk of cronD.out.split(/^@@ /m).slice(1)) {
    const nl = chunk.indexOf('\n');
    const file = chunk.slice(0, nl).trim();
    // Some Linux distributions place user-format root entries in /etc/cron.d/root.
    entries.push(...parseUnmanagedCronLines(chunk.slice(nl + 1), file, !/\/root$/.test(file), 'root'));
  }

  for (const chunk of spoolTabs.out.split(/^@@ /m).slice(1)) {
    const nl = chunk.indexOf('\n');
    const user = chunk.slice(0, nl).trim();
    entries.push(...parseUnmanagedCronLines(chunk.slice(nl + 1), `crontab (${user})`, false, user));
  }

  return entries.map((e) => ({
    id: `x${createHash('sha1').update(`${e.source}|${e.schedule}|${e.user}|${e.command}`).digest('hex').slice(0, 11)}`,
    name: systemJobName(e.command),
    schedule: e.schedule,
    command: e.command,
    source: e.source,
    user: e.user,
    enabled: true,
    nextRun: nextCronInstant(e.schedule, zone),
  }));
}
