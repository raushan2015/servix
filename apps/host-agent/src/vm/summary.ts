// Author: RAUSHAN KUMAR CHAUDHARY
import { access } from 'node:fs/promises';
import type { VmSummary } from '@servix/types';
import type { Overview } from '../overview.js';
import { domstats } from './domains.js';
import { listPools } from './resources.js';
import { libvirtStatus } from './virsh.js';

/** Header tiles + host usage; works (with zero VMs) when libvirt is missing. */
export async function vmSummary(overview: Overview): Promise<VmSummary> {
  const [lv, o, kvm] = await Promise.all([
    libvirtStatus(),
    overview.build(),
    access('/dev/kvm').then(
      () => true,
      () => false,
    ),
  ]);
  const stats = lv.available ? await domstats().catch(() => []) : [];
  const pools = lv.available
    ? (await listPools().catch(() => [])).filter((p) => p.state === 'active')
    : [];
  // Pools can share one filesystem; count each (capacity, available) pair once.
  const unique = [...new Map(pools.map((p) => [`${p.capacity}:${p.available}`, p])).values()];
  const disks = o.disks.filter((d) => d.capacity);
  const storageTotal = unique.length
    ? unique.reduce((a, p) => a + p.capacity, 0)
    : disks.reduce((a, d) => a + (d.capacity ?? 0), 0);
  const storageUsed = unique.length
    ? unique.reduce((a, p) => a + p.allocation, 0)
    : disks.reduce((a, d) => a + (d.used ?? 0), 0);
  return {
    libvirt: { available: lv.available, version: lv.version, reason: lv.reason },
    kvm,
    total: stats.length,
    running: stats.filter((s) => s.state === 'running').length,
    stopped: stats.filter((s) => s.state === 'shutoff' || s.state === 'crashed').length,
    paused: stats.filter((s) => s.state === 'paused' || s.state === 'suspended').length,
    host: {
      cpuPct: o.cpu.usagePct,
      cores: o.cpu.cores,
      threads: o.cpu.threads,
      memUsed: o.memory.used,
      memTotal: o.memory.total,
      storageUsed,
      storageTotal,
    },
  };
}
