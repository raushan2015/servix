// Author: RAUSHAN KUMAR CHAUDHARY
import { open } from 'node:fs/promises';
import type { HostActivityItem } from '@servix/types';
import { host, read } from '../fs-util.js';
import { fromWall, hostTimeZone } from '../host-time.js';
import { containerChanges } from './docker.js';
import { processStartedAt } from './processes.js';

const DAY = 86_400_000;

/** Last `bytes` of a (possibly huge) log file. */
async function tail(path: string, bytes = 2 * 1024 * 1024): Promise<string> {
  try {
    const fh = await open(path, 'r');
    try {
      const { size } = await fh.stat();
      const start = Math.max(0, size - bytes);
      const buf = Buffer.alloc(size - start);
      await fh.read(buf, 0, buf.length, start);
      return buf.toString('utf8');
    } finally {
      await fh.close();
    }
  } catch {
    return '';
  }
}

/** ISO (rsyslog high-precision) or classic "Sep 24 10:10:23" syslog timestamps. */
function logTime(line: string): Date | null {
  const iso = /^(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)/.exec(line)?.[1];
  if (iso) return new Date(iso);
  const classic = /^([A-Z][a-z]{2}\s+\d+\s+\d{2}:\d{2}:\d{2})/.exec(line)?.[1];
  if (!classic) return null;
  const d = new Date(`${classic} ${new Date().getFullYear()}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function sshActivity(since: number): Promise<HostActivityItem[]> {
  const text = (await tail(host('/var/log/auth.log'))) || (await tail(host('/var/log/secure'))) || (await tail(host('/var/log/syslog')));
  const out: HostActivityItem[] = [];
  // One line per user + source: automation that logs in every hour should not bury everything else.
  const logins = new Map<string, { at: Date; user: string; from: string; method: string; count: number }>();
  let failed = 0;
  let lastFailed: { at: Date; from: string } | null = null;
  for (const line of text.split('\n')) {
    const at = logTime(line);
    if (!at || at.getTime() < since) continue;
    const ok = /Accepted (\w+) for (\S+) from (\S+)/.exec(line);
    if (ok) {
      const key = `${ok[2]}@${ok[3]}`;
      const prev = logins.get(key);
      logins.set(key, { at, user: ok[2]!, from: ok[3]!, method: ok[1]!, count: (prev?.count ?? 0) + 1 });
    }
    const bad = /Failed (?:password|publickey) for (?:invalid user )?\S+ from (\S+)/.exec(line);
    if (bad) {
      failed++;
      lastFailed = { at, from: bad[1]! };
    }
  }
  for (const l of logins.values()) {
    out.push({ id: `login-${l.at.getTime()}-${l.user}`, kind: 'login', title: 'User login', detail: `${l.user} via SSH (${l.method}) from ${l.from}${l.count > 1 ? ` · ${l.count}× in 24h` : ''}`, at: l.at.toISOString() });
  }
  if (failed && lastFailed) {
    out.push({ id: `login-failed-${lastFailed.at.getTime()}`, kind: 'login_failed', title: `${failed} failed SSH login${failed > 1 ? 's' : ''} (24h)`, detail: `Latest from ${lastFailed.from}`, at: lastFailed.at.toISOString() });
  }
  return out;
}

/** apt (Debian/Ubuntu) and dnf (Fedora/RHEL) history. */
async function updateActivity(since: number): Promise<HostActivityItem[]> {
  const out: HostActivityItem[] = [];
  const apt = await tail(host('/var/log/apt/history.log'), 512 * 1024);
  const zone = await hostTimeZone();
  for (const block of apt.split(/\n\s*\n/)) {
    const start = /Start-Date:\s*(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/.exec(block);
    if (!start) continue;
    // apt writes the server's own clock time; the agent may run in another time zone (UTC in a container).
    const [y, mo, d] = start[1]!.split('-').map(Number) as [number, number, number];
    const [h, mi, sec] = start[2]!.split(':').map(Number) as [number, number, number];
    const at = fromWall(zone, y, mo, d, h, mi, sec);
    if (at.getTime() < since - 6 * DAY) continue; // updates: last 7 days
    const count = (k: string) => (new RegExp(`^${k}: (.*)$`, 'm').exec(block)?.[1]?.split('), ').length ?? 0);
    const upgraded = count('Upgrade');
    const installed = count('Install');
    const removed = count('Remove');
    if (!upgraded && !installed && !removed) continue;
    const parts = [upgraded && `${upgraded} upgraded`, installed && `${installed} installed`, removed && `${removed} removed`].filter(Boolean).join(', ');
    out.push({ id: `apt-${at.getTime()}`, kind: 'update', title: 'System update', detail: `Packages: ${parts}`, at: at.toISOString() });
  }
  const dnf = await tail(host('/var/log/dnf.rpm.log'), 256 * 1024);
  const dnfLines = dnf.split('\n').filter((l) => /SUBDEBUG (Upgrade|Installed):/.test(l));
  if (dnfLines.length) {
    const at = logTime(dnfLines.at(-1)!) ?? new Date();
    out.push({ id: `dnf-${at.getTime()}`, kind: 'update', title: 'System update', detail: `${dnfLines.length} package changes`, at: at.toISOString() });
  }
  return out;
}

async function dockerActivity(bootedAt: Date): Promise<HostActivityItem[]> {
  const out: HostActivityItem[] = [];
  const daemon = await processStartedAt('dockerd', bootedAt);
  if (daemon) out.push({ id: `dockerd-${daemon.getTime()}`, kind: 'docker', title: 'Docker service started', detail: 'Docker daemon is running', at: daemon.toISOString() });
  // Containers started in the same minute (e.g. autostart at boot) become one line.
  const byMinute = new Map<string, typeof changes>();
  const changes = await containerChanges(24);
  for (const c of changes) {
    const key = `${c.action}-${Math.floor(c.at.getTime() / 60_000)}`;
    byMinute.set(key, [...(byMinute.get(key) ?? []), c]);
  }
  for (const group of byMinute.values()) {
    const c = group[0]!;
    const at = new Date(Math.max(...group.map((g) => g.at.getTime())));
    const verb = c.action === 'started' ? 'started' : c.action === 'stopped' ? 'stopped' : 'exited';
    const title = group.length > 1 ? `${group.length} containers ${verb}` : c.action === 'exited' ? `Container exited (code ${c.exitCode})` : `Container ${verb}`;
    const names = group.map((g) => g.name).sort();
    const detail = group.length > 1 ? `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3} more` : ''}` : `${c.name} (${c.image})`;
    out.push({ id: `docker-${at.getTime()}-${verb}-${names[0]}`, kind: 'docker', title, detail, at: at.toISOString() });
  }
  return out;
}

/** Recent Server Activity, newest first. */
export async function collectActivity(bootedAt: Date, limit: number): Promise<HostActivityItem[]> {
  const since = Date.now() - DAY;
  const kernel = (await read('/proc/sys/kernel/osrelease')) ?? '';
  const items: HostActivityItem[] = [
    { id: `boot-${bootedAt.getTime()}`, kind: 'boot', title: 'System boot completed', detail: `Kernel ${kernel}`, at: bootedAt.toISOString() },
    ...(await dockerActivity(bootedAt)),
    ...(await sshActivity(since)),
    ...(await updateActivity(since)),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
