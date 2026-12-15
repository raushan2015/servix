// Author: RAUSHAN KUMAR CHAUDHARY
import { engineJson } from './engine.js';

interface RawStats {
  cpu_stats: { cpu_usage: { total_usage: number }; system_cpu_usage?: number; online_cpus?: number };
  memory_stats: { usage?: number; limit?: number; stats?: { inactive_file?: number; cache?: number } };
  networks?: Record<string, { rx_bytes: number; tx_bytes: number }>;
}

export interface ContainerSample {
  t: number;
  cpu: number;
  mem: number;
  memLimit: number;
}

/**
 * Per-container CPU/memory every 10 s (one-shot stats; CPU % from our own
 * previous reading), 30 minutes of history each.
 */
export class ContainerStats {
  private readonly prev = new Map<string, { total: number; system: number }>();
  readonly history = new Map<string, ContainerSample[]>();

  latest(id: string): ContainerSample | undefined {
    return this.history.get(id)?.at(-1);
  }

  async sample() {
    const running = await engineJson<{ Id: string }[]>('GET', '/containers/json');
    const alive = new Set(running.map((c) => c.Id));
    for (const id of [...this.history.keys()]) if (!alive.has(id)) {
      this.history.delete(id);
      this.prev.delete(id);
    }
    await Promise.all(
      running.map(async ({ Id }) => {
        try {
          const s = await engineJson<RawStats>('GET', `/containers/${Id}/stats?stream=false&one-shot=true`, undefined, 8000);
          const total = s.cpu_stats.cpu_usage.total_usage;
          const system = s.cpu_stats.system_cpu_usage ?? 0;
          const cpus = s.cpu_stats.online_cpus ?? 1;
          const p = this.prev.get(Id);
          this.prev.set(Id, { total, system });
          const cpu = p && system > p.system ? ((total - p.total) / (system - p.system)) * cpus * 100 : 0;
          const cache = s.memory_stats.stats?.inactive_file ?? s.memory_stats.stats?.cache ?? 0;
          const sample = { t: Date.now(), cpu: Math.max(0, Math.round(cpu * 10) / 10), mem: Math.max(0, (s.memory_stats.usage ?? 0) - cache), memLimit: s.memory_stats.limit ?? 0 };
          const list = this.history.get(Id) ?? [];
          list.push(sample);
          if (list.length > 180) list.shift();
          this.history.set(Id, list);
        } catch {
          /* container stopped between list and stats */
        }
      }),
    );
  }
}
