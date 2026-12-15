// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP } from 'node:net';
import type { BannedIp, Fail2banJail, Fail2banOverview } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { fromWall, hostTimeZone } from '../../host-time.js';
import { AgentError, bad } from '../../http.js';
import { hostPackageManager } from '../install-package.js';
import { parseJailStatus, setFail2ban } from './fail2ban.js';

const DEFAULTS_FILE = '/etc/fail2ban/jail.d/zz-servix-defaults.local';
const jailFile = (j: string) => `/etc/fail2ban/jail.d/zz-servix-${j}.local`;
const JAIL = /^[A-Za-z0-9_.-]{1,64}$/;
const client = (...a: string[]) => hostCmd(['fail2ban-client', ...a], 30_000);

/** Section names in jail.conf / jail.local (every jail the configuration knows). Pure (tested). */
export function jailSections(text: string): string[] {
  return [...text.matchAll(/^\[([^\]]+)\]\s*$/gm)].map((m) => m[1]!).filter((n) => !/^(DEFAULT|INCLUDES|Definition|Init)$/i.test(n) && JAIL.test(n));
}

/** "1.2.3.4 \t2026-09-22 10:12:01 + 3600 = 2026-09-22 11:12:01" lines of `get <jail> banip --with-time`. Pure (tested). */
export function parseBanTimes(text: string, zone = 'UTC'): Map<string, { at: string | null; until: string | null }> {
  const wall = (s: string) => {
    const [d, t] = s.split(' ');
    const [y, mo, day] = d!.split('-').map(Number);
    const [h, mi, se] = t!.split(':').map(Number);
    return fromWall(zone, y!, mo!, day!, h, mi, se).toISOString();
  };
  const out = new Map<string, { at: string | null; until: string | null }>();
  for (const line of text.split('\n')) {
    const m = /^(\S+)\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s*\+\s*-?\d+\s*=\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}|-?\d+)?/.exec(line.trim());
    if (m && isIP(m[1]!)) out.set(m[1]!, { at: wall(m[2]!), until: m[3] && /^\d{4}-/.test(m[3]) ? wall(m[3]) : null });
  }
  return out;
}

const num = async (jail: string, k: string) => {
  const r = await client('get', jail, k);
  const n = Number(r.out.trim().split('\n').pop());
  return r.code === 0 && Number.isFinite(n) ? n : null;
};

export async function fail2banOverview(): Promise<Fail2banOverview> {
  const installed = (await hostCmd(['sh', '-c', 'command -v fail2ban-client'])).code === 0;
  const empty = { installed, running: false, jails: [], available: [], banned: [], defaults: { banTimeMin: null, findTimeMin: null, maxRetry: null, ignoreIp: [] }, packageManager: installed ? null : await hostPackageManager() };
  if (!installed) return empty;
  const conf = [await hostRead('/etc/fail2ban/jail.conf'), await hostRead('/etc/fail2ban/jail.local')].join('\n');
  const known = [...new Set(jailSections(conf))];
  const running = /pong/.test((await client('ping')).out);
  const def = (await hostRead(DEFAULTS_FILE)) ?? '';
  const defVal = (k: string) => {
    const m = new RegExp(`^${k}\\s*=\\s*(\\S+)`, 'm').exec(def);
    return m ? m[1]! : null;
  };
  if (!running) return { ...empty, available: known, defaults: { banTimeMin: defVal('bantime') ? parseInt(defVal('bantime')!, 10) : null, findTimeMin: defVal('findtime') ? parseInt(defVal('findtime')!, 10) : null, maxRetry: defVal('maxretry') ? Number(defVal('maxretry')) : null, ignoreIp: (defVal('ignoreip') ?? '').split(/[\s,]+/).filter(Boolean) } };
  const names = (/Jail list:\s*(.*)$/m.exec((await client('status')).out)?.[1] ?? '').split(/,\s*/).map((s) => s.trim()).filter(Boolean);
  const zone = await hostTimeZone();
  const jails: Fail2banJail[] = [];
  const banned: BannedIp[] = [];
  for (const j of names) {
    const st = parseJailStatus((await client('status', j)).out);
    const [maxRetry, ban, find] = await Promise.all([num(j, 'maxretry'), num(j, 'bantime'), num(j, 'findtime')]);
    jails.push({ name: j, enabled: true, banned: st.banned.length, totalBanned: st.totalBanned ?? 0, failed: st.failed ?? 0, maxRetry, banTimeMin: ban != null ? Math.round(ban / 60) : null, findTimeMin: find != null ? Math.round(find / 60) : null });
    const times = parseBanTimes((await client('get', j, 'banip', '--with-time')).out, zone);
    for (const ip of st.banned) banned.push({ ip, jail: j, bannedAt: times.get(ip)?.at ?? null, expiresAt: times.get(ip)?.until ?? null });
  }
  const ignore = (await client('get', names[0] ?? 'sshd', 'ignoreip')).out.split('\n').map((l) => l.replace(/^[|`\s-]+/, '').trim()).filter((l) => isIP(l.split('/')[0]!));
  const first = jails[0];
  return {
    installed,
    running,
    jails,
    available: known.filter((k) => !names.includes(k)),
    banned,
    defaults: { banTimeMin: defVal('bantime') ? parseInt(defVal('bantime')!, 10) : (first?.banTimeMin ?? null), findTimeMin: defVal('findtime') ? parseInt(defVal('findtime')!, 10) : (first?.findTimeMin ?? null), maxRetry: defVal('maxretry') ? Number(defVal('maxretry')) : (first?.maxRetry ?? null), ignoreIp: ignore },
    packageManager: null,
  };
}

async function reload(file: string, before: string | null) {
  const r = await client('reload');
  if (r.code !== 0) {
    if (before == null) await hostCmd(['rm', '-f', file]);
    else await hostWrite(file, before);
    await client('reload');
    throw new AgentError(422, 'FAIL2BAN_FAILED', `Fail2ban did not accept it, so it was undone: ${(r.err || r.out).trim().split('\n').slice(-1)[0] ?? ''}`);
  }
}

/** Switch a jail on or off (its own jail.d file, which wins over the distro's). */
export async function setJailEnabled(b: Record<string, unknown>): Promise<{ ok: true }> {
  const jail = typeof b.jail === 'string' && JAIL.test(b.jail) ? b.jail : null;
  if (!jail) throw bad('INVALID_INPUT', 'Invalid jail name');
  const on = b.enabled === true;
  // The SSH jail picks its log source (auth log or journal) the same way as on Remote Access.
  if (jail === 'sshd') {
    await setFail2ban({ enabled: on });
    return { ok: true };
  }
  // A file for a jail the configuration does not define makes every later reload report errors.
  const conf = [await hostRead('/etc/fail2ban/jail.conf'), await hostRead('/etc/fail2ban/jail.local')].join('\n');
  if (!jailSections(conf).includes(jail)) throw bad('INVALID_INPUT', `Fail2ban has no jail called ${jail}`);
  const logFile = (await hostCmd(['sh', '-c', 'for f in /var/log/auth.log /var/log/secure; do [ -f "$f" ] && exit 0; done; exit 1'])).code === 0;
  const journal = (await hostCmd(['sh', '-c', 'command -v journalctl >/dev/null && [ -d /run/systemd/journal ]'])).code === 0;
  const lines = [`[${jail}]`, `enabled = ${on}`, ...(on && !logFile && journal ? ['backend = systemd'] : [])];
  const file = jailFile(jail);
  const before = await hostRead(file);
  const text = `# Managed by Servix (My Server › Settings › Security)\n${lines.join('\n')}\n`;
  await hostWrite(file, text);
  await reload(file, before);
  return { ok: true };
}

/** Defaults for every jail: ban time, find time, retries, never-ban list. */
export async function setFail2banDefaults(b: Record<string, unknown>): Promise<{ ok: true }> {
  const n = (v: unknown, min: number, max: number, what: string) => {
    const x = Number(v);
    if (!Number.isInteger(x) || x < min || x > max) throw bad('INVALID_INPUT', `${what}: ${min}–${max}`);
    return x;
  };
  const lines = ['# Managed by Servix (My Server › Settings › Security)', '[DEFAULT]'];
  if (b.banTimeMin != null) lines.push(`bantime = ${n(b.banTimeMin, 1, 525_600, 'Ban time')}m`);
  if (b.findTimeMin != null) lines.push(`findtime = ${n(b.findTimeMin, 1, 10_080, 'Find time')}m`);
  if (b.maxRetry != null) lines.push(`maxretry = ${n(b.maxRetry, 1, 100, 'Max retry')}`);
  if (Array.isArray(b.ignoreIp)) {
    const ips = b.ignoreIp.map(String).map((s) => s.trim()).filter(Boolean);
    const badOne = ips.find((ip) => !isIP(ip.split('/')[0]!));
    if (badOne) throw bad('INVALID_INPUT', `${badOne} is not an address or range`);
    lines.push(`ignoreip = ${['127.0.0.1/8', '::1', ...ips.filter((i) => i !== '127.0.0.1/8' && i !== '::1')].join(' ')}`);
  }
  const before = await hostRead(DEFAULTS_FILE);
  await hostWrite(DEFAULTS_FILE, `${lines.join('\n')}\n`);
  await reload(DEFAULTS_FILE, before);
  return { ok: true };
}

export async function unbanEverywhere(ip: unknown): Promise<{ ok: true }> {
  if (typeof ip !== 'string' || !isIP(ip)) throw bad('INVALID_INPUT', 'Invalid IP address');
  const r = await client('unban', ip);
  if (r.code !== 0) throw new AgentError(422, 'UNBAN_FAILED', (r.err || r.out).trim());
  return { ok: true };
}

/** Ban an address in a jail by hand. */
export async function banIp(b: Record<string, unknown>): Promise<{ ok: true }> {
  const ip = typeof b.ip === 'string' ? b.ip.trim() : '';
  if (!isIP(ip)) throw bad('INVALID_INPUT', 'Invalid IP address');
  const jail = typeof b.jail === 'string' && JAIL.test(b.jail) ? b.jail : 'sshd';
  // Banning the server's own address would cut it off from itself (health checks, tunnels, this page).
  const own = (await hostCmd(['sh', '-c', "ip -o addr show 2>/dev/null | awk '{print $4}' | cut -d/ -f1"])).out.split('\n').map((x) => x.trim()).filter(Boolean);
  if (/^127\./.test(ip) || ip === '::1' || own.includes(ip)) throw bad('INVALID_INPUT', `${ip} is an address of this server and cannot be banned`);
  const r = await client('set', jail, 'banip', ip);
  if (r.code !== 0) throw new AgentError(422, 'BAN_FAILED', (r.err || r.out).trim());
  return { ok: true };
}
