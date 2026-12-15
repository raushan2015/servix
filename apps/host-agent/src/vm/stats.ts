// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmDetail } from '@servix/types';
import type { VmSampler } from './domains.js';
import { domstats } from './domains.js';
import { libvirtStatus } from './virsh.js';

interface Prev {
  at: number;
  cpuTime: number;
  rx: number;
  tx: number;
}

/**
 * Per-VM CPU (% of its vCPUs), memory and disk every 10 s from one
 * `virsh domstats` call; 30 minutes of history each.
 */
export class VmStats implements VmSampler {
  private readonly prev = new Map<string, Prev>();
  private readonly cpu = new Map<string, number>();
  private readonly net = new Map<string, { rx: number; tx: number }>();
  private readonly hist = new Map<string, VmDetail['history']>();

  cpuPct = (name: string) => this.cpu.get(name) ?? null;
  history = (name: string) => this.hist.get(name) ?? [];
  rates = (name: string) => this.net.get(name) ?? { rx: 0, tx: 0 };

  async sample() {
    if (!(await libvirtStatus()).available) return;
    const now = Date.now();
    const stats = await domstats();
    const alive = new Set(stats.filter((s) => s.state === 'running').map((s) => s.name));
    for (const name of [...this.prev.keys()])
      if (!alive.has(name)) {
        this.prev.delete(name);
        this.cpu.delete(name);
        this.net.delete(name);
      }
    for (const s of stats) {
      if (s.state !== 'running') continue;
      const p = this.prev.get(s.name);
      this.prev.set(s.name, { at: now, cpuTime: s.cpuTime, rx: s.rx, tx: s.tx });
      if (!p || now <= p.at) continue;
      const secs = (now - p.at) / 1000;
      const cpu = Math.min(
        100,
        Math.max(0, ((s.cpuTime - p.cpuTime) / 1e9 / secs / Math.max(1, s.vcpus)) * 100),
      );
      this.cpu.set(s.name, Math.round(cpu * 10) / 10);
      this.net.set(s.name, {
        rx: Math.max(0, (s.rx - p.rx) / secs),
        tx: Math.max(0, (s.tx - p.tx) / secs),
      });
      const list = this.hist.get(s.name) ?? [];
      list.push({
        t: new Date(now).toISOString(),
        cpu: Math.round(cpu * 10) / 10,
        mem: s.memMax && s.memUsed != null ? Math.round((s.memUsed / s.memMax) * 1000) / 10 : 0,
        disk: s.diskCap ? Math.round((s.diskAlloc / s.diskCap) * 1000) / 10 : 0,
      });
      if (list.length > 180) list.shift();
      this.hist.set(s.name, list);
    }
  }
}
