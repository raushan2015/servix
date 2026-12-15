// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP } from 'node:net';
import type { Fail2banStatus, HostTask } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { hostPackageManager } from '../install-package.js';
import { serviceCtl } from '../service-ctl.js';
import { installTool } from '../tools/actions.js';

/** Sorts after the distro's jail.d files, so these values win. */
export const JAIL_FILE = '/etc/fail2ban/jail.d/zz-servix-sshd.local';
const JAIL = 'sshd';

/** `fail2ban-client status sshd`. Pure (tested). */
export function parseJailStatus(text: string): { failed: number | null; banned: string[]; totalBanned: number | null } {
  const num = (k: string) => {
    const m = new RegExp(`${k}:\\s*(\\d+)`).exec(text);
    return m ? Number(m[1]) : null;
  };
  const list = /Banned IP list:\s*(.*)$/m.exec(text)?.[1]?.trim() ?? '';
  return { failed: num('Currently failed'), banned: list ? list.split(/\s+/) : [], totalBanned: num('Total banned') };
}

const client = (...args: string[]) => hostCmd(['fail2ban-client', ...args], 30_000);
const getNum = async (k: string) => {
  const r = await client('get', JAIL, k);
  const n = Number(r.out.trim().split('\n').pop());
  return r.code === 0 && Number.isFinite(n) ? n : null;
};

export async function fail2banStatus(): Promise<Fail2banStatus> {
  const installed = (await hostCmd(['sh', '-c', 'command -v fail2ban-client'])).code === 0;
  if (!installed) return { installed, running: false, jailEnabled: false, maxRetry: null, banTime: null, findTime: null, banned: [], totalBanned: null, packageManager: await hostPackageManager() };
  const running = /pong/.test((await client('ping')).out);
  const st = running ? await client('status', JAIL) : null;
  const jail = st?.code === 0 ? parseJailStatus(st.out) : null;
  const [maxRetry, ban, find] = jail ? await Promise.all([getNum('maxretry'), getNum('bantime'), getNum('findtime')]) : [null, null, null];
  // Not running: show what the saved jail file says.
  const saved = !jail ? ((await hostRead(JAIL_FILE)) ?? '') : '';
  const cfg = (k: string) => {
    const v = new RegExp(`^${k}\\s*=\\s*(\\d+)(m?)`, 'm').exec(saved);
    return v ? Number(v[1]) * (v[2] ? 60 : 1) : null;
  };
  return {
    installed,
    running,
    jailEnabled: !!jail || /^enabled\s*=\s*true/m.test(saved),
    maxRetry: maxRetry ?? cfg('maxretry'),
    banTime: ban != null ? Math.round(ban / 60) : cfg('bantime') != null ? Math.round(cfg('bantime')! / 60) : null,
    findTime: find != null ? Math.round(find / 60) : cfg('findtime') != null ? Math.round(cfg('findtime')! / 60) : null,
    banned: jail?.banned ?? [],
    totalBanned: jail?.totalBanned ?? null,
    packageManager: null,
  };
}

/** Full `fail2ban-client status sshd` text (View Fail2ban Status). */
export async function fail2banReport(): Promise<{ text: string }> {
  const [a, b] = await Promise.all([client('status'), client('status', JAIL)]);
  return { text: `${a.out || a.err}\n${b.out || b.err}`.trim() };
}

/**
 * sshd jail on/off with its limits, in a jail.d file. On systems that keep
 * logs only in journald (no auth.log / secure), the jail reads the journal.
 */
export async function setFail2ban(b: Record<string, unknown>): Promise<Fail2banStatus> {
  const cur = await fail2banStatus();
  if (!cur.installed) throw new AgentError(503, 'FAIL2BAN_NOT_INSTALLED', 'Fail2ban is not installed on this server');
  const enabled = typeof b.enabled === 'boolean' ? b.enabled : cur.jailEnabled;
  const n = (v: unknown, fallback: number | null, def: number, min: number, max: number, what: string) => {
    const x = v === undefined ? (fallback ?? def) : Number(v);
    if (!Number.isInteger(x) || x < min || x > max) throw bad('INVALID_INPUT', `${what}: ${min}–${max}`);
    return x;
  };
  const maxRetry = n(b.maxRetry, cur.maxRetry, 5, 1, 100, 'Max retry attempts');
  const banTime = n(b.banTime, cur.banTime, 60, 1, 525_600, 'Ban time (minutes)');
  const findTime = n(b.findTime, cur.findTime, 10, 1, 10_080, 'Find time (minutes)');
  // Read sshd's failures where they really are: a log file (auth.log, secure, messages) or the journal.
  const logFile = (await hostCmd(['sh', '-c', 'for f in /var/log/auth.log /var/log/secure /var/log/messages; do [ -f "$f" ] && { echo "$f"; exit 0; }; done; exit 1'])).out.trim();
  const journal = (await hostCmd(['sh', '-c', 'command -v journalctl >/dev/null && [ -d /run/systemd/journal ]'])).code === 0;
  if (enabled && !logFile && !journal) throw new AgentError(422, 'NO_SSH_LOG', 'sshd logs go nowhere Fail2ban can read (no /var/log/auth.log, /var/log/secure or systemd journal). Install a syslog daemon such as rsyslog first.');
  const backend = logFile ? ['backend = auto', `logpath = ${logFile}`] : ['backend = systemd'];
  const text = ['# Managed by Servix (My Server › Settings › Remote Access)', `[${JAIL}]`, `enabled = ${enabled}`, `maxretry = ${maxRetry}`, `bantime = ${banTime}m`, `findtime = ${findTime}m`, ...backend, ''].join('\n');
  const before = await hostRead(JAIL_FILE);
  await hostWrite(JAIL_FILE, text);
  let ok = true;
  if (enabled && !cur.running) ok = await serviceCtl(['fail2ban'], 'enable');
  else if (cur.running) ok = (await client('reload')).code === 0;
  if (!ok) {
    if (before == null) await hostCmd(['rm', '-f', JAIL_FILE]);
    else await hostWrite(JAIL_FILE, before);
    if (cur.running) await client('reload');
    throw new AgentError(422, 'FAIL2BAN_FAILED', 'Fail2ban did not accept the settings, so they were undone');
  }
  return fail2banStatus();
}

export async function unban(ip: unknown): Promise<{ ok: true }> {
  if (typeof ip !== 'string' || !isIP(ip)) throw bad('INVALID_INPUT', 'Invalid IP address');
  const r = await client('set', JAIL, 'unbanip', ip);
  if (r.code !== 0) throw new AgentError(422, 'UNBAN_FAILED', (r.err || r.out).trim() || 'Could not unban');
  return { ok: true };
}

export const installFail2ban = (): Promise<HostTask> => installTool('fail2ban');
