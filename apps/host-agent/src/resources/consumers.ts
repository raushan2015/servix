// Author: RAUSHAN KUMAR CHAUDHARY
import type { ResourceManagerView } from '@servix/types';
import { read } from '../fs-util.js';
import { ProcessSampler } from '../settings/processes/sampler.js';

// The detailed process list includes arguments, users and environment-specific paths.
// Only report the process name and its service or abbreviated container ID here.
export class Consumers {
  private readonly sampler = new ProcessSampler();
  private last?: { at: number; result: Promise<ResourceManagerView['processes']> };

  list() {
    if (this.last && Date.now() - this.last.at < 12000) return this.last.result;
    const result = this.measure();
    this.last = { at: Date.now(), result };
    result.catch(() => { this.last = undefined; });
    return result;
  }

  private async measure() {
    const list = await this.sampler.list();
    const ps = list.processes.filter(p => p.pid !== process.pid && !p.kernelThread);
    const top = (key: 'cpuPct' | 'rss') => ps.filter(p => p[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 4);
    return Promise.all([...new Set([...top('cpuPct'), ...top('rss')])].map(async ({ pid, name, cpuPct, rss }) => {
      const group = await read('/proc/' + pid + '/cgroup') ?? '';
      const service = /\/system\.slice\/([\w.@-]+)\.service(?:\/|$)/m.exec(group)?.[1];
      const container = /\/docker[-/]([a-f0-9]{12})/.exec(group)?.[1];
      const owner = service || container;
      return { pid, name: owner && owner !== name ? owner + ' · ' + name : name, cpuPct, rss };
    }));
  }
}
