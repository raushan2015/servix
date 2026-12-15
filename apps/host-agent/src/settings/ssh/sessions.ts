// Author: RAUSHAN KUMAR CHAUDHARY
import type { SshSession } from '@servix/types';
import { list } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { bad, notFound } from '../../http.js';
import { bootTimeMs, HZ, readProc, type ProcRaw } from '../processes/proc-read.js';

const PRIV = /^sshd(?:-session)?: (\S+?) \[priv\]$/;
const CHILD = /^sshd(?:-session)?: (\S+?)@(\S+)$/;

/** Peer address per pid from `ss -Htnp state established`. Pure (tested). */
export function parseSsPeers(text: string): Map<number, { ip: string; port: number }> {
  const out = new Map<number, { ip: string; port: number }>();
  for (const line of text.split('\n')) {
    const cols = line.trim().split(/\s+/);
    // Recv-Q Send-Q Local Peer users:((…))
    const peer = cols[3];
    if (!peer) continue;
    const m = /^\[?(.+?)\]?:(\d+)$/.exec(peer);
    if (!m) continue;
    for (const p of line.matchAll(/pid=(\d+)/g)) out.set(Number(p[1]), { ip: m[1]!.replace(/^::ffff:/, ''), port: Number(m[2]) });
  }
  return out;
}

/** Current SSH logins: one per privileged sshd session process. */
export async function listSessions(): Promise<SshSession[]> {
  const pids = (await list('/proc')).filter((p) => /^\d+$/.test(p)).map(Number);
  const all = (await Promise.all(pids.map(readProc))).filter((p): p is ProcRaw => !!p);
  const procs = all.filter((p) => p.name === 'sshd' || p.name.startsWith('sshd-sess'));
  const [ss, boot] = await Promise.all([hostCmd(['ss', '-Htnp', 'state', 'established']), bootTimeMs()]);
  const peers = parseSsPeers(ss.out);
  const out: SshSession[] = [];
  const privPids = new Set(procs.filter((p) => PRIV.test(p.cmdline.trim())).map((p) => p.pid));
  for (const p of procs) {
    // Privilege-separated logins: "[priv]" parent + "user@tty" child. root logins: one "root@tty" process.
    const standalone = CHILD.exec(p.cmdline.trim());
    const m = PRIV.exec(p.cmdline.trim()) ?? (standalone && !privPids.has(p.ppid) ? standalone : null);
    if (!m) continue;
    const child = standalone && !privPids.has(p.ppid) ? p : procs.find((c) => c.ppid === p.pid && CHILD.test(c.cmdline.trim()));
    // A "[priv]" process with no "user@tty" child is a connection still typing its password (or guessing one) — not a login.
    if (!child) continue;
    const cm = CHILD.exec(child.cmdline.trim());
    const tty = cm && cm[2] !== 'notty' ? cm[2]! : null;
    const grandchildren = all.filter((g) => g.ppid === child.pid);
    const kind = tty ? 'shell' : grandchildren.some((g) => /sftp/.test(g.cmdline)) || !grandchildren.length ? 'sftp' : 'command';
    const peer = peers.get(p.pid) ?? peers.get(child.pid) ?? null;
    let idleSec: number | null = null;
    if (tty) {
      const st = await hostCmd(['stat', '-c', '%X', `/dev/${tty}`]);
      const at = Number(st.out.trim());
      if (at) idleSec = Math.max(0, Math.round(Date.now() / 1000 - at));
    }
    out.push({ pid: p.pid, user: m[1]!, ip: peer?.ip ?? null, port: peer?.port ?? null, tty, kind, startedAt: new Date(boot + (p.startTicks / HZ) * 1000).toISOString(), idleSec });
  }
  return out.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

/** End an SSH session (its privileged sshd process). */
export async function terminateSession(pid: unknown): Promise<{ ok: true }> {
  const n = Number(pid);
  if (!Number.isInteger(n) || n < 2) throw bad('INVALID_INPUT', 'Invalid session');
  const p = await readProc(n);
  const parent = p ? await readProc(p.ppid) : null;
  const ok = !!p && (PRIV.test(p.cmdline.trim()) || (CHILD.test(p.cmdline.trim()) && !PRIV.test(parent?.cmdline.trim() ?? '')));
  if (!ok) throw notFound('SSH session');
  await hostCmd(['kill', '-TERM', String(n)]);
  return { ok: true };
}
