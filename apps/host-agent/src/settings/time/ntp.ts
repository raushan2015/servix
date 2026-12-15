// Author: RAUSHAN KUMAR CHAUDHARY
import type { NtpServer, NtpService } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWhich, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { processRunning, serviceCtl } from '../service-ctl.js';
import { isUnraid, setIdent } from '../unraid.js';

const HOST_RE = /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$|^\[?[0-9a-fA-F:]+\]?$/;
const BEGIN = '# BEGIN SERVIX NTP (My Server › Settings) — changes here are overwritten';
const END = '# END SERVIX NTP';
const OFF = '#servix-off ';

export interface NtpStatus {
  enabled: boolean | null;
  synchronized: boolean | null;
  lastSync: string | null;
  offsetMs: number | null;
  delayMs: number | null;
}

/** One NTP daemon: where its servers live, how to read its state, and how to control it. */
interface NtpDriver {
  service: Exclude<NtpService, null>;
  units: string[];
  configPath(): Promise<string>;
  servers(): Promise<{ servers: NtpServer[]; defaults: string[] }>;
  writeServers(list: NtpServer[]): Promise<void>;
  status(): Promise<NtpStatus>;
  syncNow(): Promise<void>;
}

const num = (s: string | undefined) => (s != null && Number.isFinite(Number(s)) ? Number(s) : null);

export function checkServer(v: unknown): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!HOST_RE.test(s)) throw bad('INVALID_SERVER', 'Enter a host name or IP address, e.g. pool.ntp.org');
  return s;
}

// ── Config files with server/pool lines (chrony, ntpd, openntpd) ──

/**
 * Servix keeps the list in a marked block (disabled entries commented with
 * "#servix-off"); server lines elsewhere are commented out the same way so
 * only the block decides.
 */
export function readServerLines(text: string, keywords: string[]): NtpServer[] {
  const kw = keywords.join('|');
  const out: NtpServer[] = [];
  let inBlock = false;
  for (const raw of text.split('\n')) {
    if (raw === BEGIN) inBlock = true;
    if (raw === END) inBlock = false;
    const on = new RegExp(`^\\s*(?:${kw})\\s+(\\S+)`).exec(raw);
    // Disabled entries count only inside the block; lines Servix silenced elsewhere were replaced by it.
    const off = inBlock ? new RegExp(`^${OFF}(?:${kw})\\s+(\\S+)`).exec(raw) : null;
    const m = on ?? off;
    if (m && !out.some((x) => x.address === m[1])) out.push({ address: m[1]!, enabled: !!on });
  }
  return out;
}

/**
 * address → its directive as written (keyword and options such as "nts",
 * "maxsources 1", "prefer"), from active and silenced lines alike. Saving the
 * list must not turn "pool x iburst nts" into a plain "server x iburst".
 */
export function serverDirectives(text: string, keywords: string[]): Map<string, string> {
  const re = new RegExp(`^\\s*(?:${OFF})?((?:${keywords.join('|')})\\s+(\\S+).*?)\\s*$`);
  const map = new Map<string, string>();
  for (const raw of text.split('\n')) {
    const m = re.exec(raw);
    if (m && !map.has(m[2]!)) map.set(m[2]!, m[1]!);
  }
  return map;
}

/** The servers the distribution shipped, which Servix silenced outside its block ("Reset to Defaults"). */
export function silencedDefaults(text: string, keywords: string[]): string[] {
  const re = new RegExp(`^${OFF}(?:${keywords.join('|')})\\s+(\\S+)`);
  const out: string[] = [];
  let inBlock = false;
  for (const raw of text.split('\n')) {
    if (raw === BEGIN) inBlock = true;
    if (raw === END) inBlock = false;
    const m = inBlock ? null : re.exec(raw);
    if (m && !out.includes(m[1]!)) out.push(m[1]!);
  }
  return out;
}

export function writeServerLines(text: string, keywords: string[], list: NtpServer[], render: (s: string) => string): string {
  const kw = keywords.join('|');
  const known = serverDirectives(text, keywords);
  const outside = text
    .replace(new RegExp(`\\n?${BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${END}\\n?`), '\n')
    .split('\n')
    .map((l) => (new RegExp(`^\\s*(?:${kw})\\s+\\S+`).test(l) ? `${OFF}${l.trim()}` : l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
  const block = [BEGIN, ...list.map((s) => `${s.enabled ? '' : OFF}${known.get(s.address) ?? render(s.address)}`), END].join('\n');
  return `${outside}\n\n${block}\n`;
}

function fileDriver(service: 'chrony' | 'ntpd' | 'openntpd', units: string[], paths: string[], keywords: string[], render: (s: string) => string, readStatus: () => Promise<NtpStatus>, sync: () => Promise<void>): NtpDriver {
  const configPath = async () => {
    for (const p of paths) if (await hostStat(p)) return p;
    return paths[0]!;
  };
  // chrony on Ubuntu 24.04+ keeps its pools in sources.d.
  const sourcesD = async () => (service === 'chrony' ? (await hostCmd(['sh', '-c', 'cat /etc/chrony/sources.d/*.sources 2>/dev/null'])).out : '');
  return {
    service,
    units,
    configPath,
    async servers() {
      const text = (await hostRead(await configPath())) ?? '';
      let servers = readServerLines(text, keywords);
      const extra = await sourcesD();
      for (const s of readServerLines(extra, keywords)) if (!servers.some((x) => x.address === s.address)) servers.push(s);
      if (service === 'ntpd' && (await isUnraid())) servers = servers.filter((s) => !/^127\./.test(s.address));
      return { servers, defaults: [...new Set([...silencedDefaults(text, keywords), ...silencedDefaults(extra, keywords)])] };
    },
    async writeServers(list) {
      const path = await configPath();
      const shipped = serverDirectives(await sourcesD(), keywords);
      await hostWrite(path, writeServerLines((await hostRead(path)) ?? '', keywords, list, (a) => shipped.get(a) ?? render(a)));
      if (service === 'chrony') {
        // Silence the distro's sources.d pools so the block is the whole list.
        await hostCmd(['sh', '-c', `for f in /etc/chrony/sources.d/*.sources; do [ -f "$f" ] && sed -i -E 's/^[[:space:]]*(server|pool)[[:space:]]/${OFF}&/' "$f"; done`]);
      }
      if (service === 'ntpd' && (await isUnraid())) {
        const on = list.filter((s) => s.enabled).map((s) => s.address);
        await setIdent({ NTP_SERVER1: on[0] ?? '', NTP_SERVER2: on[1] ?? '', NTP_SERVER3: on[2] ?? '', NTP_SERVER4: on[3] ?? '' });
      }
      // The list lives in the main config file, which every one of these daemons reads only when it starts
      // ("chronyc reload sources" re-reads sources.d alone and would leave chrony without any server).
      // A daemon the owner switched off stays off; it reads the new list when it is started.
      if ((await readStatus()).enabled !== false && !(await serviceCtl(units, 'restart'))) throw new AgentError(422, 'NTP_FAILED', `The server list was saved to ${path}, but ${service} could not be restarted to use it`);
    },
    status: readStatus,
    syncNow: sync,
  };
}

// chronyc -c tracking: refid,name,stratum,ref-time,system-offset,last-offset,rms,freq,resid,skew,root-delay,root-disp,interval,leap
async function chronyStatus(): Promise<NtpStatus> {
  const enabled = await processRunning('chronyd');
  const r = await hostCmd(['chronyc', '-c', 'tracking']);
  const f = r.out.trim().split(',');
  if (r.code !== 0 || f.length < 14) return { enabled, synchronized: enabled ? false : null, lastSync: null, offsetMs: null, delayMs: null };
  const ref = num(f[3]);
  return {
    enabled,
    synchronized: f[13] !== 'Not synchronised' && Number(f[2]) > 0,
    lastSync: ref ? new Date(ref * 1000).toISOString() : null,
    offsetMs: num(f[5]) != null ? Math.round(num(f[5])! * 1e6) / 1e3 : null,
    delayMs: num(f[10]) != null ? Math.round(num(f[10])! * 1e6) / 1e3 : null,
  };
}

// ntpq -pn: the selected peer's line starts with "*"; delay and offset are in ms.
async function ntpqStatus(): Promise<NtpStatus> {
  const enabled = await processRunning('ntpd', 'ntpsec');
  const r = await hostCmd(['ntpq', '-pn']);
  const peer = r.out.split('\n').find((l) => l.startsWith('*'));
  const c = peer?.trim().split(/\s+/) ?? [];
  return { enabled, synchronized: enabled ? !!peer : null, lastSync: null, offsetMs: num(c[8]), delayMs: num(c[7]) };
}

async function openntpdStatus(): Promise<NtpStatus> {
  const enabled = await processRunning('ntpd', 'openntpd');
  const r = await hostCmd(['ntpctl', '-s', 'status']);
  return { enabled, synchronized: enabled ? /clock synced/.test(r.out) : null, lastSync: null, offsetMs: num(/offset\s+(-?[\d.]+)ms/.exec(r.out)?.[1]), delayMs: null };
}

const chrony = fileDriver('chrony', ['chronyd', 'chrony'], ['/etc/chrony/chrony.conf', '/etc/chrony.conf'], ['server', 'pool'], (s) => `${/pool/.test(s) ? 'pool' : 'server'} ${s} iburst`, chronyStatus, async () => {
  await hostCmd(['chronyc', 'burst', '4/4']);
  const r = await hostCmd(['chronyc', 'makestep']);
  if (r.code !== 0) throw new AgentError(422, 'SYNC_FAILED', `chronyc makestep failed: ${(r.err || r.out).trim()}`);
});
const ntpd = fileDriver('ntpd', ['ntpsec', 'ntp', 'ntpd'], ['/etc/ntpsec/ntp.conf', '/etc/ntp.conf'], ['server', 'pool'], (s) => `${/pool/.test(s) ? 'pool' : 'server'} ${s} iburst`, ntpqStatus, async () => {
  if (!(await serviceCtl(['ntpsec', 'ntp', 'ntpd'], 'restart'))) throw new AgentError(422, 'SYNC_FAILED', 'Could not restart ntpd');
});
const openntpd = fileDriver('openntpd', ['openntpd', 'ntpd'], ['/etc/openntpd/ntpd.conf', '/etc/ntpd.conf'], ['servers', 'server'], (s) => `servers ${s}`, openntpdStatus, async () => {
  if (!(await serviceCtl(['openntpd', 'ntpd'], 'restart'))) throw new AgentError(422, 'SYNC_FAILED', 'Could not restart OpenNTPD');
});

// ── systemd-timesyncd: NTP= in a drop-in, disabled servers as a comment ──

const TS_DROPIN = '/etc/systemd/timesyncd.conf.d/servix.conf';
const TS_OFF = '# servix-disabled:';

const timesyncd: NtpDriver = {
  service: 'systemd-timesyncd',
  units: ['systemd-timesyncd'],
  configPath: async () => TS_DROPIN,
  async servers() {
    const r = await hostCmd(['sh', '-c', 'cat /etc/systemd/timesyncd.conf /usr/lib/systemd/timesyncd.conf.d/*.conf /etc/systemd/timesyncd.conf.d/*.conf 2>/dev/null']);
    let ntp: string[] = [];
    let fallback: string[] = [];
    let commentedFallback: string[] = [];
    for (const line of r.out.split('\n')) {
      const m = /^\s*(#?)\s*(NTP|FallbackNTP)=(.*)$/.exec(line);
      if (!m) continue;
      const list = m[3]!.trim().split(/\s+/).filter(Boolean);
      if (m[1] && m[2] === 'FallbackNTP') commentedFallback = list;
      else if (!m[1] && m[2] === 'NTP') ntp = list;
      else if (!m[1] && m[2] === 'FallbackNTP') fallback = list;
    }
    const off = ((await hostRead(TS_DROPIN)) ?? '')
      .split('\n')
      .filter((l) => l.startsWith(TS_OFF))
      .flatMap((l) => l.slice(TS_OFF.length).trim().split(/\s+/).filter(Boolean));
    return {
      servers: [...ntp.map((address) => ({ address, enabled: true })), ...off.filter((a) => !ntp.includes(a)).map((address) => ({ address, enabled: false }))],
      defaults: fallback.length ? fallback : commentedFallback,
    };
  },
  async writeServers(list) {
    const on = list.filter((s) => s.enabled).map((s) => s.address);
    const off = list.filter((s) => !s.enabled).map((s) => s.address);
    await hostCmd(['mkdir', '-p', '/etc/systemd/timesyncd.conf.d']);
    await hostWrite(TS_DROPIN, `# Managed in Servix (My Server › Settings › Time).\n[Time]\nNTP=${on.join(' ')}\n${off.length ? `${TS_OFF} ${off.join(' ')}\n` : ''}`);
    await serviceCtl(['systemd-timesyncd'], 'restart');
  },
  async status() {
    const r = await hostCmd(['timedatectl', 'show', '-p', 'NTP', '-p', 'NTPSynchronized']);
    const v = Object.fromEntries(r.out.split('\n').map((l) => l.split('=')));
    const clock = await hostStat('/var/lib/systemd/timesync/clock');
    const t = await hostCmd(['timedatectl', 'timesync-status']);
    const ms = (label: string) => {
      const m = new RegExp(`${label}:\\s*([+-]?[\\d.]+)(us|ms|s)`).exec(t.out);
      if (!m) return null;
      const n = Number(m[1]);
      return Math.round((m[2] === 's' ? n * 1000 : m[2] === 'us' ? n / 1000 : n) * 1000) / 1000;
    };
    return { enabled: r.code === 0 ? v.NTP === 'yes' : null, synchronized: r.code === 0 ? v.NTPSynchronized === 'yes' : null, lastSync: clock ? clock.mtime.toISOString() : null, offsetMs: ms('Offset'), delayMs: ms('Delay') };
  },
  async syncNow() {
    if (!(await serviceCtl(['systemd-timesyncd'], 'restart'))) throw new AgentError(422, 'SYNC_FAILED', 'Could not restart systemd-timesyncd');
  },
};

/** The NTP daemon in use: the running one first, then the installed one. */
export async function ntpDriver(): Promise<NtpDriver | null> {
  if (await processRunning('chronyd')) return chrony;
  if (await processRunning('systemd-timesyncd')) return timesyncd;
  if (await processRunning('ntpd', 'ntpsec')) return (await hostWhich('ntpctl')) ? openntpd : ntpd;
  if (await hostWhich('chronyc')) return chrony;
  if ((await hostHasSystemd()) && (await hostCmd(['systemctl', 'cat', 'systemd-timesyncd.service'])).code === 0) return timesyncd;
  if (await hostWhich('ntpq')) return ntpd;
  if (await hostWhich('ntpctl')) return openntpd;
  return null;
}

export async function requireNtp(): Promise<NtpDriver> {
  const d = await ntpDriver();
  if (!d) throw new AgentError(422, 'NO_NTP', 'No NTP client (chrony, systemd-timesyncd, ntpd or OpenNTPD) is installed on this server');
  return d;
}

export async function setNtpEnabled(on: unknown): Promise<{ ok: true }> {
  const d = await requireNtp();
  let done = false;
  if (d.service === 'systemd-timesyncd') done = (await hostCmd(['timedatectl', 'set-ntp', on === true ? 'true' : 'false'], 30_000)).code === 0;
  if (!done) done = await serviceCtl(d.units, on === true ? 'enable' : 'disable');
  if (!done) throw new AgentError(422, 'NTP_FAILED', `Could not ${on === true ? 'start' : 'stop'} ${d.service}`);
  if (await isUnraid()) await setIdent({ USE_NTP: on === true ? 'yes' : 'no' });
  return { ok: true };
}

export async function setNtpServers(v: unknown): Promise<{ ok: true }> {
  if (!Array.isArray(v) || v.length > 20) throw bad('INVALID_INPUT', 'servers: up to 20 entries');
  const list = v.map((s) => ({ address: checkServer((s as NtpServer).address), enabled: (s as NtpServer).enabled !== false }));
  if (new Set(list.map((s) => s.address)).size !== list.length) throw bad('INVALID_INPUT', 'A server is listed twice');
  await (await requireNtp()).writeServers(list);
  return { ok: true };
}

export async function syncNow(): Promise<{ ok: true }> {
  const d = await requireNtp();
  if ((await d.status()).enabled === false) throw new AgentError(422, 'NTP_OFF', 'Time synchronization is switched off — turn it on first');
  await d.syncNow();
  return { ok: true };
}
