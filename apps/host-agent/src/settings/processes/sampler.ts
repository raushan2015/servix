// Author: RAUSHAN KUMAR CHAUDHARY
import { cpus } from 'node:os';
import type { HostProcess, ProcessCounts, ProcessList } from '@servix/types';
import { readMeminfo } from '../../collectors/memory.js';
import { list } from '../../fs-util.js';
import { bootTimeMs, HZ, readProc, type ProcRaw } from './proc-read.js';
import { userName, userNames } from './users.js';

interface Snapshot {
  at: number;
  procs: ProcRaw[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

async function snapshot(): Promise<Snapshot> {
  const pids = (await list('/proc')).filter((p) => /^\d+$/.test(p)).map(Number);
  const procs = (await Promise.all(pids.map(readProc))).filter((p): p is ProcRaw => !!p);
  return { at: Date.now(), procs };
}

export function countStates(ps: { state: string }[]): ProcessCounts {
  const c: ProcessCounts = { total: ps.length, running: 0, sleeping: 0, stopped: 0, zombie: 0, idle: 0 };
  for (const p of ps) {
    if (p.state === 'R') c.running++;
    else if (p.state === 'S' || p.state === 'D') c.sleeping++;
    else if (p.state === 'T' || p.state === 't') c.stopped++;
    else if (p.state === 'Z') c.zombie++;
    else if (p.state === 'I') c.idle++;
  }
  return c;
}

/**
 * Process list with CPU % from the change in CPU time since the previous
 * snapshot (top's method). A fresh sampler measures over half a second.
 */
export class ProcessSampler {
  private prev: Snapshot | null = null;
  private last: { at: number; value: Promise<ProcessList> } | null = null;

  list(): Promise<ProcessList> {
    // Several panels ask at once: answer them from one measurement.
    if (this.last && Date.now() - this.last.at < 2000) return this.last.value;
    const value = this.measure();
    this.last = { at: Date.now(), value };
    value.catch(() => (this.last = null));
    return value;
  }

  private async measure(): Promise<ProcessList> {
    let before = this.prev;
    if (!before || Date.now() - before.at > 60_000) {
      before = await snapshot();
      await new Promise((r) => setTimeout(r, 500));
    }
    const now = await snapshot();
    this.prev = now;
    const seconds = Math.max(0.1, (now.at - before.at) / 1000);
    const prevTicks = new Map(before.procs.map((p) => [p.pid, p.cpuTicks]));
    const [names, mem, boot] = await Promise.all([userNames(), readMeminfo(), bootTimeMs()]);
    const processes: HostProcess[] = now.procs.map((p) => {
      const was = prevTicks.get(p.pid);
      const cpuPct = was == null ? 0 : Math.max(0, ((p.cpuTicks - was) / HZ / seconds) * 100);
      return {
        pid: p.pid,
        ppid: p.ppid,
        user: userName(names, p.uid),
        uid: p.uid,
        cpuPct: round1(cpuPct),
        memPct: mem.total ? round1((p.rss / mem.total) * 100) : 0,
        vsz: p.vsz,
        rss: p.rss,
        state: p.state,
        name: p.name,
        command: p.cmdline || `[${p.name}]`,
        kernelThread: p.kernelThread,
        container: p.container,
        threads: p.threads,
        nice: p.nice,
        startedAt: new Date(boot + (p.startTicks / HZ) * 1000).toISOString(),
      };
    });
    return { collectedAt: new Date(now.at).toISOString(), cores: cpus().length, memTotal: mem.total, counts: countStates(processes), processes };
  }
}
