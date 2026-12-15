// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';

export interface ProcInfo {
  comm: string;
  startedAt: string | null;
  threads: number | null;
  cpuPct: number | null;
  rssBytes: number | null;
  user: string | null;
}

/** utime+stime (ticks), thread count and start time (ticks after boot) from /proc/<pid>/stat. Pure (tested). */
export function parseStat(stat: string): { ticks: number; threads: number; start: number } | null {
  const rest = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  // rest[0] is field 3 (state); field n is rest[n - 3].
  const f = (n: number) => Number(rest[n - 3]);
  return rest.length > 20 ? { ticks: f(14) + f(15), threads: f(20), start: f(22) } : null;
}

/** Name, start time, threads, CPU % (sampled over 0.5 s), memory and user of a host process — any init system. */
export async function procInfo(pid: number): Promise<ProcInfo | null> {
  const [s1, status, uptime, passwd, tck] = await Promise.all([hostRead(`/proc/${pid}/stat`), hostRead(`/proc/${pid}/status`), hostRead('/proc/stat'), hostRead('/etc/passwd'), hostCmd(['getconf', 'CLK_TCK'])]);
  const a = s1 ? parseStat(s1) : null;
  if (!a || !status) return null;
  const hz = Number(tck.out.trim()) || 100;
  await new Promise((r) => setTimeout(r, 500));
  const s2 = await hostRead(`/proc/${pid}/stat`);
  const b = s2 ? parseStat(s2) : null;
  const btime = Number(/^btime (\d+)/m.exec(uptime ?? '')?.[1] ?? 0);
  const uid = /^Uid:\s+(\d+)/m.exec(status)?.[1];
  const user = uid != null ? ((passwd ?? '').split('\n').find((l) => l.split(':')[2] === uid)?.split(':')[0] ?? uid) : null;
  const rss = Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1] ?? 0) * 1024;
  return {
    comm: /^Name:\s+(.*)$/m.exec(status)?.[1]?.trim() ?? '',
    startedAt: btime ? new Date((btime + a.start / hz) * 1000).toISOString() : null,
    threads: a.threads || null,
    cpuPct: b ? Math.round(((b.ticks - a.ticks) / hz / 0.5) * 1000) / 10 : null,
    rssBytes: rss || null,
    user,
  };
}
