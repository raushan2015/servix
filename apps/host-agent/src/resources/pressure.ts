// Author: RAUSHAN KUMAR CHAUDHARY
import type { ResourceManagerView, ResourcePolicy, ResourceSample } from '@servix/types';
import { readMeminfo } from '../collectors/memory.js';
import { readPsi } from '../compute/inventory/collect.js';

export const defaults: ResourcePolicy = {
  revision: 0, enabled: false, reserveMiB: 2048, cpuThresholdPct: 80,
  backgroundCpuPct: 100, backgroundMemoryMiB: 2048, idleMinutes: 30,
  deferTagged: false, units: [], apps: [],
};

export async function sample(cpuPct: number): Promise<ResourceSample | null> {
  const [memory, io, mem] = await Promise.all([readMeminfo(), readPsi('/proc/pressure/io'), readPsi('/proc/pressure/memory')]);
  if (!memory.total || !Number.isFinite(cpuPct)) return null;
  return { cpuPct, availableMiB: Math.floor(memory.available / 1048576), ioPressure: io.someAvg10, memoryPressure: mem.someAvg10, sampledAt: new Date().toISOString() };
}

// A single busy sample must not flap limits. Low available RAM needs immediate relief.
// Occupied swap alone is not evidence of current pressure.
export class Pressure {
  state: ResourceManagerView['pressure'] = 'unknown';
  private hits = 0;
  private calm = 0;
  private quietSamples = 0;
  get constrained() { return ['busy', 'critical', 'recovering'].includes(this.state); }
  get quiet() { return this.quietSamples >= 4 && !this.constrained; }

  observe(s: ResourceSample | null, p: ResourcePolicy, networkBps = 0) {
    if (!s) {
      this.hits = this.calm = this.quietSamples = 0;
      if (!this.constrained) this.state = 'unknown';
      return;
    }
    const critical = s.availableMiB < p.reserveMiB || (s.memoryPressure ?? 0) >= 10;
    const busy = critical || s.cpuPct >= p.cpuThresholdPct || (s.ioPressure ?? 0) >= 25 || (s.memoryPressure ?? 0) >= 3;
    const calm = s.cpuPct < p.cpuThresholdPct - 10 && s.availableMiB >= p.reserveMiB * 1.1 &&
      (s.ioPressure ?? 0) < 12 && (s.memoryPressure ?? 0) < 1;
    this.hits = busy ? this.hits + 1 : 0;
    this.calm = calm ? this.calm + 1 : 0;
    this.quietSamples = calm && s.cpuPct < 40 && networkBps < 1048576 ? this.quietSamples + 1 : 0;
    if (critical) this.state = 'critical';
    else if (this.hits >= 2 || (busy && this.constrained)) this.state = 'busy';
    else if (this.constrained && this.calm < 4) this.state = 'recovering';
    else this.state = 'normal';
  }
}
