// Author: RAUSHAN KUMAR CHAUDHARY
import { list, read } from '../fs-util.js';

/** Start time of the oldest process with this command name (host PID namespace). */
export async function processStartedAt(comm: string, bootedAt: Date): Promise<Date | null> {
  const ticks = 100; // USER_HZ on Linux
  let best: number | null = null;
  for (const pid of (await list('/proc')).filter((p) => /^\d+$/.test(p))) {
    if ((await read(`/proc/${pid}/comm`)) !== comm) continue;
    const stat = await read(`/proc/${pid}/stat`);
    const start = Number(stat?.slice(stat.lastIndexOf(')') + 2).split(' ')[19]);
    if (Number.isFinite(start) && (best == null || start < best)) best = start;
  }
  return best == null ? null : new Date(bootedAt.getTime() + (best / ticks) * 1000);
}
