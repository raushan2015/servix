// Author: RAUSHAN KUMAR CHAUDHARY
import type { TimeSyncOverview, NtpServerStat, TimeSyncLog, NtpServer } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostTimeZone } from '../../host-time.js';
import { ntpDriver, type NtpStatus } from './ntp.js';
import { timeSettings } from './status.js';
import { recordNtpSample } from './history.js';
import { utcOffset } from './timezone.js';

/** "13 minutes ago" / "in 17 minutes" for a Date offset from now. */
function ago(at: Date): string {
  const s = Math.max(0, Math.round((Date.now() - at.getTime()) / 1000));
  if (s < 60) return `${s} seconds ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const inWhen = (s: number) => {
  if (s < 90) return `in ${Math.round(s)} seconds`;
  const m = Math.round(s / 60);
  if (m < 90) return `in ${m} minutes`;
  const h = Math.round(m / 60);
  if (h < 36) return `in ${h} hours`;
  return `in ${Math.round(h / 24)} days`;
};

const fmtOffset = (ms: number | null): string => (ms == null ? '—' : `${ms >= 0 ? '+' : ''}${ms.toFixed(3)} ms`);

/** "853" / "14m" / "5h" / "2d" (chrony's LastRx, ntpq's when) → "14 minutes ago"; "-" (never) → "—". */
export function sinceText(v: string): string {
  const m = /^(\d+)([mhdy]?)$/.exec(v.trim());
  if (!m) return '—';
  const s = Number(m[1]) * (m[2] === 'm' ? 60 : m[2] === 'h' ? 3600 : m[2] === 'd' ? 86_400 : m[2] === 'y' ? 31_536_000 : 1);
  return ago(new Date(Date.now() - s * 1000));
}

interface SourceRow {
  state: string;
  stratum: number;
  lastRx: string;
  offsetMs: number | null;
  /** Seconds until this source is asked again (poll interval minus time since its last answer). */
  nextS: number | null;
  /** Answered at least one of the last eight polls (null where the daemon does not say). */
  reachable: boolean | null;
}

/** `chronyc -N sources` rows: state, address, stratum, poll, reach, lastRx, offset. */
export function chronySources(out: string): Map<string, SourceRow> {
  const map = new Map<string, SourceRow>();
  for (const line of out.split('\n').slice(2)) {
    // Tally is '^' + one of * + - ? x (or '~' for too-variable sources), then the resolved host name.
    const m = /^(\S{1,2})\s+(\S+)\s+(\d+)\s+(\d+)\s+([0-9]+|\?)\s+(\S+)\s+\S+\[(.*?)\].*$/.exec(line.trim());
    if (!m) continue;
    const tally = m[1]!;
    const name = m[2]!;
    // "[+4402us]" — µs by default; chrony prints ms with an m suffix.
    const om = /([+-]?[\d.]+)([a-zµ]*)/.exec(m[7] ?? '');
    let offsetMs: number | null = null;
    if (om) {
      const n = Number(om[1]);
      const unit = om[2] ?? '';
      if (Number.isFinite(n)) offsetMs = unit === 's' ? n * 1000 : unit === 'ms' ? n : unit === 'us' || unit === 'µs' ? n / 1000 : unit === 'ns' ? n / 1e6 : n;
    }
    const lastRxRaw = m[6] ?? '';
    const rx = /^\d+$/.test(lastRxRaw) ? Number(lastRxRaw) : null;
    map.set(name, { state: tally, stratum: Number(m[3]) || 0, lastRx: sinceText(lastRxRaw), offsetMs, nextS: rx == null ? null : 2 ** Number(m[4]) - rx, reachable: m[5] === '?' ? null : Number.parseInt(m[5]!, 8) > 0 });
  }
  return map;
}

/** `ntpq -pn`: tally char, remote, refid, st, t, when, poll, reach, delay, offset(ms), jitter. */
export function ntpqPeers(out: string): Map<string, SourceRow> {
  const map = new Map<string, SourceRow>();
  for (const line of out.split('\n')) {
    const m = /^([*+#x\-o.\s])((?:\d{1,3}\.){3}\d{1,3}|\S+)\s+\S+\s+(\d+)\s+\w\s+(\S+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+([+-]?[\d.]+)/.exec(line);
    if (!m) continue;
    const when = m[4] ?? '';
    const offset = Number(m[8]);
    map.set(m[2]!, { state: m[1]!.trim(), stratum: Number(m[3]) || 0, lastRx: sinceText(when), offsetMs: Number.isFinite(offset) ? offset : null, nextS: /^\d+$/.test(when) ? Number(m[5]) - Number(when) : null, reachable: Number.parseInt(m[6]!, 8) > 0 });
  }
  return map;
}

/** `timedatectl timesync-status`: the single server timesyncd is using. */
export function timesyncdServer(out: string): { name: string; address: string; stratum: number; offsetMs: number | null; delayMs: number | null } | null {
  // "Server: 185.125.190.56 (ntp.ubuntu.com)" — the address, then the configured name.
  const m = /^\s*Server:\s*(\S+)(?:\s+\((.+)\))?/m.exec(out);
  if (!m) return null;
  const address = m[1]!;
  const server = m[2]?.trim() || address;
  const ms = (label: string) => {
    const m = new RegExp(`^\\s*${label}:\\s*([+-]?[\\d.]+)\\s*(us|ms|s|ns)`, 'm').exec(out);
    if (!m) return null;
    const n = Number(m[1]);
    if (!Number.isFinite(n)) return null;
    return m[2] === 'ns' ? n / 1e6 : m[2] === 'us' ? n / 1000 : m[2] === 's' ? n * 1000 : n;
  };
  return { name: server, address, stratum: Number(/^\s*Stratum:\s*(\d+)/m.exec(out)?.[1]) || 0, offsetMs: ms('Offset'), delayMs: ms('Delay') };
}

/** Real journal lines of the NTP daemon, newest first. */
async function ntpLogs(units: string[]): Promise<TimeSyncLog[]> {
  if (!units.length) return [];
  const r = await hostCmd(['journalctl', ...units.flatMap((u) => ['-u', u]), '-n', '15', '--no-pager', '-o', 'json'], 15_000);
  if (r.code !== 0 || !r.out.trim()) return syslogLines(units);
  const zone = await hostTimeZone();
  const logs: TimeSyncLog[] = [];
  for (const line of r.out.trim().split('\n')) {
    let rec: { __REALTIME_TIMESTAMP?: string; PRIORITY?: string; MESSAGE?: string | number[] };
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const at = rec.__REALTIME_TIMESTAMP ? new Date(Number(rec.__REALTIME_TIMESTAMP) / 1000) : null;
    const msg = Array.isArray(rec.MESSAGE) ? Buffer.from(rec.MESSAGE).toString('utf8') : rec.MESSAGE ?? '';
    if (!msg) continue;
    const pr = Number(rec.PRIORITY ?? 6);
    const level: TimeSyncLog['level'] = pr <= 3 ? 'ERROR' : pr === 4 ? 'WARN' : 'INFO';
    logs.unshift({ time: at ? at.toLocaleString('en-US', { timeZone: zone, month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).replace(',', '') : '', level, message: msg });
  }
  return logs;
}

/** Without a journal (OpenRC, sysvinit): the daemon's lines in the syslog file, newest first. */
async function syslogLines(units: string[]): Promise<TimeSyncLog[]> {
  const names = [...new Set([...units, 'chronyd', 'ntpd'])].join('|');
  const r = await hostCmd(['sh', '-c', 'for f in /var/log/messages /var/log/syslog; do [ -r "$f" ] && { grep -E "$1" "$f" | tail -n 15; break; }; done', 'sh', ` (${names})(\\[[0-9]+\\])?: `], 15_000);
  return r.out
    .split('\n')
    .filter(Boolean)
    .reverse()
    .map((line) => {
      const m = /^(.*?)\s+\S+\s+(?:\S+\s+)?[\w.-]+(?:\[\d+\])?:\s+(.*)$/.exec(line);
      const message = m?.[2] ?? line;
      return { time: m?.[1] ?? '', level: /error|fail|could not|can't/i.test(message) ? ('WARN' as const) : ('INFO' as const), message };
    });
}

/** systemd-timesyncd poll interval in seconds (`timedatectl show-timesync -p PollIntervalUSec`). */
async function timesyncdPoll(): Promise<number | null> {
  const r = await hostCmd(['timedatectl', 'show-timesync', '-p', 'PollIntervalUSec'], 10_000);
  const m = /PollIntervalUSec=(\d+)/.exec(r.out);
  return m ? Math.round(Number(m[1]) / 1e6) : null;
}

/** chrony's update interval in seconds (`chronyc tracking`, last field is the update interval in s). */
async function chronyInterval(): Promise<number | null> {
  const r = await hostCmd(['chronyc', '-c', 'tracking']);
  const f = r.out.trim().split(',');
  const n = Number(f[12]);
  return r.code === 0 && f.length >= 14 && Number.isFinite(n) && n >= 1 ? Math.round(n) : null;
}

const intervalText = (s: number | null): string =>
  s == null ? 'Automatic (system default)' : s < 120 ? `Every ${s} seconds` : s < 7200 ? `Every ${Math.round(s / 60)} minutes` : `Every ${Math.round(s / 3600)} hours`;

/** The real state of the host's clock: system/RTC times, the NTP daemon in use, its servers and per-server stats, and its recent journal lines. */
export async function timeSyncOverview(): Promise<TimeSyncOverview> {
  const [settings, driver, tdc] = await Promise.all([timeSettings(), ntpDriver(), hostCmd(['timedatectl', 'status'], 10_000)]);

  const zone = settings.timeZone;
  const offset = utcOffset(zone);
  const long = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'long' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? zone;
  // timedatectl prints "Etc/UTC (UTC, +0000)" — the abbr and offset come from the zone file.
  // Without timedatectl, `date` on the host reads the same zone file.
  const abbr = /\(([^,()]+),/.exec(tdc.out)?.[1] ?? (/^[A-Za-z]{2,6}$/.exec((await hostCmd(['date', '+%Z'], 10_000)).out.trim())?.[0] || null) ?? new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? offset;

  const status: NtpStatus | null = driver ? await driver.status() : null;
  const serverLists = await driver?.servers();
  const servers: NtpServer[] = serverLists?.servers ?? [];
  const defaults = serverLists?.defaults ?? [];
  const configPath = (await driver?.configPath().catch(() => null)) ?? null;

  // Per-server statistics from the daemon the host actually runs.
  const ntpServers: NtpServerStat[] = [];
  let poll: number | null = null;
  /** Seconds until the daemon asks its selected server again, where it tells. */
  let nextS: number | null = null;
  if (driver?.service === 'chrony') {
    // chrony resolves pools to numbered hosts (ntp.ubuntu.com → 1-4.ntp.ubuntu.com):
    // every source it tracks is a server the host is really syncing with.
    const src = chronySources((await hostCmd(['chronyc', '-N', 'sources'])).out);
    poll = await chronyInterval();
    const resolved = [...src.entries()];
    const rows: { address: string; status: NtpServerStat['status']; stratum: number; lastRx: string; offsetMs: number | null }[] = [];
    for (const [name, v] of resolved) {
      // * selected, + combined, - answers but is left out of the average: all in use. A server that answered none of the
      // last polls is offline; the rest (just started, or a time chrony distrusts) answer but are not used yet.
      rows.push({ address: name, status: /[*+-]$/.test(v.state) ? 'Online' : v.reachable === false ? 'Offline' : 'Unknown', stratum: v.stratum, lastRx: v.lastRx, offsetMs: v.offsetMs });
      // Next exchange: the soonest poll of any reachable server.
      if (/[*+-]$/.test(v.state) && v.nextS != null && v.nextS > 0 && (nextS == null || v.nextS < nextS)) nextS = v.nextS;
    }
    // Configured servers with no source row yet (just added, or disabled) still show.
    for (const s of servers) {
      if (!resolved.some(([name]) => name === s.address || name.endsWith(`.${s.address}`) || s.address.endsWith(`.${name}`))) {
        rows.push({ address: s.address, status: s.enabled ? 'Unknown' : 'Offline', stratum: 0, lastRx: '—', offsetMs: null });
      }
    }
    ntpServers.push(...rows.map((r, i) => ({ id: i + 1, address: r.address, status: r.status, stratum: r.stratum, lastResponse: r.lastRx, offset: fmtOffset(r.offsetMs) })));
  } else if (driver?.service === 'systemd-timesyncd') {
    const ts = timesyncdServer((await hostCmd(['timedatectl', 'timesync-status'], 10_000)).out);
    poll = await timesyncdPoll();
    for (const [i, s] of servers.entries()) {
      const active = ts && (ts.name === s.address || ts.address === s.address);
      ntpServers.push({
        id: i + 1,
        address: s.address,
        status: !s.enabled ? 'Offline' : active ? 'Online' : 'Unknown',
        stratum: active ? ts.stratum : 0,
        lastResponse: active && status?.lastSync ? ago(new Date(status.lastSync)) : '—',
        offset: active ? fmtOffset(ts?.offsetMs ?? null) : '—',
      });
    }
    // With no NTP= list, timesyncd uses its built-in fallback servers: show the one it is really talking to.
    if (ts && !servers.some((s) => s.address === ts.name || s.address === ts.address)) {
      ntpServers.push({ id: ntpServers.length + 1, address: ts.name, status: 'Online', stratum: ts.stratum, lastResponse: status?.lastSync ? ago(new Date(status.lastSync)) : '—', offset: fmtOffset(ts.offsetMs) });
    }
    if (poll != null && status?.lastSync) nextS = poll - (Date.now() - Date.parse(status.lastSync)) / 1000;
  } else if (driver?.service === 'ntpd') {
    const peers = ntpqPeers((await hostCmd(['ntpq', '-pn'])).out);
    for (const [i, s] of servers.entries()) {
      const found = peers.get(s.address);
      if (found?.state === '*') nextS = found.nextS;
      ntpServers.push({ id: i + 1, address: s.address, status: !s.enabled || found?.reachable === false ? 'Offline' : found && /^[*+#o-]$/.test(found.state) ? 'Online' : 'Unknown', stratum: found?.stratum ?? 0, lastResponse: found?.lastRx ?? '—', offset: fmtOffset(found?.offsetMs ?? null) });
    }
  } else {
    // No daemon behind the driver (openntpd or nothing installed): list what is configured without inventing numbers.
    ntpServers.push(...servers.map((s, i) => ({ id: i + 1, address: s.address, status: 'Unknown' as const, stratum: 0, lastResponse: '—', offset: '—' })));
  }

  const logs = driver ? await ntpLogs(driver.units) : [];
  // Keep one real sample of the daemon's per-server offsets for the health chart.
  const offsets: Record<string, number | null> = {};
  for (const s of ntpServers) {
    const m = /^([+-]?[\d.]+) ms$/.exec(s.offset);
    offsets[s.address] = m ? Number(m[1]) : null;
  }
  await recordNtpSample({ at: new Date().toISOString(), offsets }).catch(() => undefined);
  const up = (await import('node:os')).uptime();

  const now = new Date();
  const systemTime = now.toLocaleString('en-US', { timeZone: zone, month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const dateFull = now.toLocaleDateString('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const rtc = settings.rtc ? new Date(settings.rtc).toLocaleString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) : 'Unknown';

  const syncAgo = status?.lastSync ? ago(new Date(status.lastSync)) : null;
  const offsetMs = status?.offsetMs ?? null;

  return {
    systemTime,
    timezoneFull: `${long} (${abbr}, UTC${offset})`,
    timezoneShort: `${zone} (${abbr})`,
    utcOffset: `UTC${offset}`,
    dateFull,

    ntpStatus: status?.synchronized === true ? 'Synchronized' : status?.enabled === false ? 'Inactive' : 'Not Synchronized',
    lastSync: syncAgo ?? 'Never',
    nextSync: status?.enabled !== true ? '—' : nextS == null || nextS <= 0 ? (status.synchronized ? 'Due now' : '—') : inWhen(nextS),

    timeOffset: fmtOffset(offsetMs),
    offsetStatus: offsetMs == null ? 'No offset reported' : Math.abs(offsetMs) < 100 ? 'Within acceptable range' : Math.abs(offsetMs) < 1000 ? 'Slightly off, acceptable' : 'Outside acceptable range',

    config: {
      enabled: status?.enabled === true,
      servers: servers.filter((s) => s.enabled).map((s) => s.address),
      defaults,
      syncInterval: intervalText(poll),
      configPath,
    },

    ntpServers,
    logs,

    details: {
      rtcTime: `${rtc}${settings.rtc ? ' (UTC)' : ''}`,
      ntpService: settings.ntpService ?? 'Not installed',
      ntpServiceActive: status?.enabled === true,
      uptime: `${Math.floor(up / 86400)} days, ${Math.floor((up % 86400) / 3600)} hours`,
    },
  };
}
