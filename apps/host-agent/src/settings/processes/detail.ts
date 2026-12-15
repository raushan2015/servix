// Author: RAUSHAN KUMAR CHAUDHARY
import { readdir, readFile, readlink } from 'node:fs/promises';
import type { ProcessDetail, ProcessEnvVar, ProcessOpenFile, ProcessSocket } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { notFound } from '../../http.js';
import { describeProgram } from './describe.js';
import type { ProcessSampler } from './sampler.js';

const tryRead = (p: string) => readFile(p, 'utf8').catch(() => null);
const tryLink = (p: string) => readlink(p).catch(() => null);

function pidOf(v: unknown): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw notFound('Process');
  return n;
}

/** systemd unit from the cgroup path ("0::/system.slice/docker.service"). */
async function unitOf(pid: number): Promise<string | null> {
  const cg = (await tryRead(`/proc/${pid}/cgroup`)) ?? '';
  return /\/([^/\s]+\.(?:service|scope))(?:\/|$)/m.exec(cg)?.[1] ?? null;
}

async function unitDescription(unit: string): Promise<string | null> {
  if (!/\.service$/.test(unit)) return null;
  const r = await hostCmd(['systemctl', 'show', '-p', 'Description', '--value', unit], 5000);
  return r.code === 0 ? r.out.trim() || null : null;
}

export async function processDetail(sampler: ProcessSampler, pidRaw: unknown): Promise<ProcessDetail> {
  const pid = pidOf(pidRaw);
  const all = (await sampler.list()).processes;
  const p = all.find((x) => x.pid === pid);
  if (!p) throw notFound('Process');
  const [unit, exe, cwd, fds] = await Promise.all([unitOf(pid), tryLink(`/proc/${pid}/exe`), tryLink(`/proc/${pid}/cwd`), readdir(`/proc/${pid}/fd`).catch(() => [])]);
  const description = (unit && (await unitDescription(unit))) || describeProgram(p.name);
  return { ...p, parentName: all.find((x) => x.pid === p.ppid)?.name ?? null, unit, description, exe: exe?.replace(/ \(deleted\)$/, '') ?? null, cwd, openFiles: fds.length };
}

const SECRET = /pass|secret|token|key|auth|credential|cookie|session|private|signature|salt|dsn|database_url/i;

/** Environment of a process; values of secret-looking variables are hidden. */
export async function processEnv(pidRaw: unknown): Promise<ProcessEnvVar[]> {
  const pid = pidOf(pidRaw);
  const raw = await tryRead(`/proc/${pid}/environ`);
  if (raw == null) throw notFound('Process');
  return raw
    .split('\0')
    .filter(Boolean)
    .map((kv) => {
      const i = kv.indexOf('=');
      const key = i < 0 ? kv : kv.slice(0, i);
      const masked = SECRET.test(key);
      return { key, value: masked ? '••••••••' : i < 0 ? '' : kv.slice(i + 1), masked };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

export async function processFiles(pidRaw: unknown): Promise<ProcessOpenFile[]> {
  const pid = pidOf(pidRaw);
  const fds = await readdir(`/proc/${pid}/fd`).catch(() => null);
  if (!fds) throw notFound('Process');
  const out: ProcessOpenFile[] = [];
  for (const fd of fds.sort((a, b) => Number(a) - Number(b)).slice(0, 500)) {
    const target = await tryLink(`/proc/${pid}/fd/${fd}`);
    if (!target) continue;
    const type: ProcessOpenFile['type'] = target.startsWith('socket:') ? 'socket' : target.startsWith('pipe:') ? 'pipe' : target.startsWith('anon_inode:') ? 'anon' : target.startsWith('/dev/') ? 'device' : target.startsWith('/') ? 'file' : 'other';
    out.push({ fd, target, type });
  }
  return out;
}

const TCP_STATES: Record<string, string> = { '01': 'ESTABLISHED', '02': 'SYN_SENT', '03': 'SYN_RECV', '04': 'FIN_WAIT1', '05': 'FIN_WAIT2', '06': 'TIME_WAIT', '07': 'CLOSE', '08': 'CLOSE_WAIT', '09': 'LAST_ACK', '0A': 'LISTEN', '0B': 'CLOSING' };

/** "0100007F:1F90" → "127.0.0.1:8080"; IPv6 is four little-endian 32-bit words. */
export function decodeAddr(hex: string): string {
  const [ip = '', port = '0'] = hex.split(':');
  const p = parseInt(port, 16);
  const bytes: number[] = [];
  for (let w = 0; w < ip.length / 8; w++) bytes.push(...(ip.slice(w * 8, w * 8 + 8).match(/../g) ?? []).reverse().map((b) => parseInt(b, 16)));
  if (bytes.length === 4) return `${bytes.join('.')}:${p}`;
  // IPv4-mapped (::ffff:a.b.c.d) reads better as plain IPv4.
  if (bytes.slice(0, 10).every((b) => b === 0) && bytes[10] === 0xff && bytes[11] === 0xff) return `${bytes.slice(12).join('.')}:${p}`;
  const groups = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ((bytes[i * 2]! << 8) | bytes[i * 2 + 1]!).toString(16));
  // Longest run of zero groups (two or more) becomes "::".
  let best = { at: -1, len: 1 };
  for (let i = 0; i < 8; ) {
    let j = i;
    while (j < 8 && groups[j] === '0') j++;
    if (j - i > best.len) best = { at: i, len: j - i };
    i = j === i ? i + 1 : j;
  }
  const addr = best.at < 0 ? groups.join(':') : `${groups.slice(0, best.at).join(':')}::${groups.slice(best.at + best.len).join(':')}`;
  return `[${addr}]:${p}`;
}

/** Sockets the process holds: its fd socket inodes matched against its network namespace's tables. */
export async function processSockets(pidRaw: unknown): Promise<ProcessSocket[]> {
  const pid = pidOf(pidRaw);
  const inodes = new Set((await processFiles(pid)).map((f) => /^socket:\[(\d+)\]$/.exec(f.target)?.[1]).filter((x): x is string => !!x));
  if (!inodes.size) return [];
  const out: ProcessSocket[] = [];
  for (const proto of ['tcp', 'tcp6', 'udp', 'udp6'] as const) {
    const t = (await tryRead(`/proc/${pid}/net/${proto}`)) ?? '';
    for (const line of t.split('\n').slice(1)) {
      const c = line.trim().split(/\s+/);
      if (c.length < 10 || !inodes.has(c[9]!)) continue;
      const udp = proto.startsWith('udp');
      out.push({ proto, local: decodeAddr(c[1]!), remote: decodeAddr(c[2]!), state: udp ? (c[3] === '07' ? 'UNCONN' : 'ESTABLISHED') : (TCP_STATES[c[3]!] ?? c[3]!) });
    }
  }
  const unix = (await tryRead(`/proc/${pid}/net/unix`)) ?? '';
  for (const line of unix.split('\n').slice(1)) {
    const c = line.trim().split(/\s+/);
    if (c.length >= 7 && inodes.has(c[6]!)) out.push({ proto: 'unix', local: c[7] ?? '(unnamed)', remote: '', state: c[5] === '01' ? 'LISTEN' : 'CONNECTED' });
  }
  return out.slice(0, 500);
}
