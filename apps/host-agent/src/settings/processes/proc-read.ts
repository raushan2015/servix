// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile } from 'node:fs/promises';

/** Clock ticks per second for /proc times (USER_HZ is 100 on every Linux ABI). */
export const HZ = 100;
const PF_KTHREAD = 0x00200000;

/** One /proc/<pid> read: the raw numbers the process list is built from. */
export interface ProcRaw {
  pid: number;
  ppid: number;
  name: string;
  state: string;
  cpuTicks: number;
  nice: number;
  threads: number;
  startTicks: number;
  kernelThread: boolean;
  uid: number;
  vsz: number;
  rss: number;
  cmdline: string;
  container: boolean;
}

const tryRead = (p: string) => readFile(p, 'utf8').catch(() => null);

export async function readProc(pid: number): Promise<ProcRaw | null> {
  const base = `/proc/${pid}`;
  const [stat, status, cmdline, cgroup] = await Promise.all([tryRead(`${base}/stat`), tryRead(`${base}/status`), tryRead(`${base}/cmdline`), tryRead(`${base}/cgroup`)]);
  if (!stat || !status) return null;
  const close = stat.lastIndexOf(')');
  const name = stat.slice(stat.indexOf('(') + 1, close);
  const r = stat.slice(close + 2).split(' ');
  const num = (i: number) => Number(r[i] ?? 0);
  const kb = (k: string) => Number(new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(status)?.[1] ?? 0) * 1024;
  const flags = num(6);
  const cmd = (cmdline ?? '').replace(/\0+$/, '').replace(/\0/g, ' ').trim();
  return {
    pid,
    ppid: num(1),
    name,
    state: r[0] ?? '?',
    cpuTicks: num(11) + num(12),
    nice: num(16),
    threads: num(17),
    startTicks: num(19),
    kernelThread: (flags & PF_KTHREAD) !== 0 || pid === 2 || num(1) === 2,
    uid: Number(/^Uid:\s+(\d+)/m.exec(status)?.[1] ?? 0),
    vsz: kb('VmSize'),
    rss: kb('VmRSS'),
    cmdline: cmd,
    container: /docker|containerd|libpod|kubepods|lxc|garden/.test(cgroup ?? ''),
  };
}

/** Boot time (epoch ms) from /proc/stat. */
export async function bootTimeMs(): Promise<number> {
  const t = (await tryRead('/proc/stat')) ?? '';
  return Number(/^btime\s+(\d+)/m.exec(t)?.[1] ?? 0) * 1000;
}
