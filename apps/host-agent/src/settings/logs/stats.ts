// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogStats } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostTimeZone } from '../../host-time.js';
import { hostStat } from '../../host-fs.js';
import { journalAvailable } from './journal.js';
import { parseLine } from './parse.js';

const HOUR = 3_600_000;

/** Per-hour counts of journal entries in a priority range: "<epoch hour> <count>" lines, counted on the host by awk. */
async function journalHourly(prio: string, since: number): Promise<Map<number, number>> {
  const script = `journalctl -q --no-pager -o short-unix --since=@${Math.floor(since / 1000)} -p ${prio} | awk '/^[0-9]+\\./ { c[int($1/3600)]++ } END { for (h in c) print h, c[h] }'`;
  const r = await hostCmd(['sh', '-c', script], 120_000);
  const out = new Map<number, number>();
  for (const line of r.out.split('\n')) {
    const [h, c] = line.trim().split(/\s+/).map(Number);
    if (Number.isFinite(h) && Number.isFinite(c)) out.set(h!, c!);
  }
  return out;
}

function summarize(byLevel: Record<keyof LogStats['levels'], Map<number, number>>, now: number, backend: LogStats['backend']): LogStats {
  const hourNow = Math.floor(now / HOUR);
  const levels = { info: 0, warning: 0, error: 0, critical: 0 };
  const hourly = new Array<number>(24).fill(0);
  let previousTotal = 0;
  for (const [level, m] of Object.entries(byLevel) as [keyof typeof levels, Map<number, number>][]) {
    for (const [h, c] of m) {
      const age = hourNow - h;
      if (age >= 0 && age < 24) {
        levels[level] += c;
        hourly[23 - age]! += c;
      } else if (age >= 24 && age < 48) previousTotal += c;
    }
  }
  return { total: levels.info + levels.warning + levels.error + levels.critical, previousTotal, levels, hourly, backend, collectedAt: new Date(now).toISOString() };
}

/** Without journald: the main syslog file, levels read from the text. */
async function syslogStats(now: number): Promise<LogStats> {
  const file = (await hostStat('/var/log/syslog')) ? '/var/log/syslog' : '/var/log/messages';
  const r = await hostCmd(['tail', '-n', '30000', file], 60_000);
  const zone = await hostTimeZone();
  const by = { info: new Map<number, number>(), warning: new Map<number, number>(), error: new Map<number, number>(), critical: new Map<number, number>() };
  for (const line of r.out.split('\n')) {
    if (!line) continue;
    const e = parseLine(line, '', '', null, zone);
    if (!e.at) continue;
    const m = by[e.level === 'debug' ? 'info' : e.level];
    const h = Math.floor(Date.parse(e.at) / HOUR);
    m.set(h, (m.get(h) ?? 0) + 1);
  }
  return summarize(by, now, 'syslog');
}

let cache: { at: number; value: Promise<LogStats> } | null = null;

/** Last-24-hours counts by level and hour (cached for a minute — counting reads two days of logs). */
export function logStats(): Promise<LogStats> {
  if (cache && Date.now() - cache.at < 60_000) return cache.value;
  const value = (async () => {
    const now = Date.now();
    if (!(await journalAvailable())) return syslogStats(now);
    const since = (Math.floor(now / HOUR) - 47) * HOUR;
    const [critical, error, warning, info] = await Promise.all(['0..2', '3..3', '4..4', '5..7'].map((p) => journalHourly(p, since)));
    const stats = summarize({ critical: critical!, error: error!, warning: warning!, info: info! }, now, 'journald');
    // journalctl without a running journald (some containers, minimal installs): count the syslog file instead.
    if (!stats.total && !stats.previousTotal && ((await hostStat('/var/log/syslog')) || (await hostStat('/var/log/messages')))) return syslogStats(now);
    return stats;
  })();
  cache = { at: Date.now(), value };
  value.catch(() => (cache = null));
  return value;
}
