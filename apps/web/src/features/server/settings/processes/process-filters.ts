// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostProcess } from '@servix/types';

export type StateFilter = '' | 'running' | 'sleeping' | 'idle' | 'stopped' | 'zombie';
export type KindFilter = '' | 'user' | 'system' | 'container' | 'kernel';
export type SortKey = 'pid' | 'user' | 'cpuPct' | 'memPct' | 'vsz' | 'rss' | 'state' | 'command';

export interface ProcessFilter {
  q: string;
  user: string;
  state: StateFilter;
  kind: KindFilter;
  /** Root and login users only (hides kernel threads and service accounts). */
  mine: boolean;
}

export const STATE_OPTIONS: [StateFilter, string][] = [
  ['', 'All States'],
  ['running', 'Running'],
  ['sleeping', 'Sleeping'],
  ['idle', 'Idle'],
  ['stopped', 'Stopped'],
  ['zombie', 'Zombie'],
];

export const KIND_OPTIONS: [KindFilter, string][] = [
  ['', 'All Processes'],
  ['user', 'User Processes'],
  ['system', 'System Processes'],
  ['container', 'Container Processes'],
  ['kernel', 'Kernel Threads'],
];

const STATE_OF: Record<Exclude<StateFilter, ''>, string[]> = { running: ['R'], sleeping: ['S', 'D'], idle: ['I'], stopped: ['T', 't'], zombie: ['Z'] };

export function matches(p: HostProcess, f: ProcessFilter): boolean {
  if (f.mine && (p.kernelThread || (p.uid !== 0 && p.uid < 1000))) return false;
  if (f.user && p.user !== f.user) return false;
  if (f.state && !STATE_OF[f.state].includes(p.state)) return false;
  if (f.kind === 'user' && (p.uid < 1000 || p.kernelThread)) return false;
  if (f.kind === 'system' && (p.uid >= 1000 || p.kernelThread)) return false;
  if (f.kind === 'container' && !p.container) return false;
  if (f.kind === 'kernel' && !p.kernelThread) return false;
  const q = f.q.trim().toLowerCase();
  if (q && !(String(p.pid) === q || p.user.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || p.command.toLowerCase().includes(q))) return false;
  return true;
}

export function sortProcesses(list: HostProcess[], key: SortKey, dir: 1 | -1): HostProcess[] {
  return [...list].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return (c || a.pid - b.pid) * dir;
  });
}

/** Top N by a metric, grouped by program name (node ×3 → one "node" line). */
export function topByName(list: HostProcess[], metric: 'cpuPct' | 'rss', n = 5): { name: string; value: number }[] {
  const by = new Map<string, number>();
  for (const p of list) if (!p.kernelThread) by.set(p.name, (by.get(p.name) ?? 0) + p[metric]);
  return [...by.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

/** CSV of the listed processes (Export List). */
export function toCsv(list: HostProcess[]): string {
  const esc = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = list.map((p) => [p.pid, p.ppid, p.user, p.cpuPct, p.memPct, p.vsz, p.rss, p.state, p.threads, p.nice, p.startedAt, p.command].map(esc).join(','));
  return ['pid,ppid,user,cpu_pct,mem_pct,vsz_bytes,rss_bytes,state,threads,nice,started_at,command', ...rows].join('\n');
}
