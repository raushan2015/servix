// Author: RAUSHAN KUMAR CHAUDHARY
import { afterEach, expect, it, vi } from 'vitest';
import * as cpu from '../src/collectors/cpu.js';
import * as docker from '../src/collectors/docker.js';
import * as capabilities from '../src/compute/capabilities/detect.js';
import { ComputeCgroupManager } from '../src/compute/cgroups/cgroup-manager.js';
import { ComputeInventoryCollector, effectiveCpuMillicores } from '../src/compute/inventory/collect.js';
import { ComputeProtectionEngine } from '../src/compute/protection/engine.js';
import { ComputeWorkloadRegistry } from '../src/compute/runtime/registry.js';
import { env } from '../src/env.js';
import * as fs from '../src/fs-util.js';
import * as host from '../src/host-cmd.js';
import { Overview } from '../src/overview.js';
import type { Sampler } from '../src/sampler.js';
import * as backup from '../src/settings/backup/jobs.js';

afterEach(() => vi.restoreAllMocks());

it('bounds CPU capacity by the current thread count, cpuset and quota', () => {
  const limits = { affinityCpus: '0-1,4,6-7', quotaMillicores: null, memoryLimitBytes: null };
  expect(effectiveCpuMillicores(8, limits)).toBe(5000);
  expect(effectiveCpuMillicores(2, limits)).toBe(2000);
  expect(effectiveCpuMillicores(8, { ...limits, quotaMillicores: 750 })).toBe(750);
  expect(effectiveCpuMillicores(8, { ...limits, affinityCpus: null })).toBe(8000);
});

it('rechecks limits and leases every tick without full inventory or Docker probes', async () => {
  const sampler = { cpu: { pct: 60 } } as Sampler;
  const inventory = new ComputeInventoryCollector(new Overview(sampler), sampler);
  const registry = new ComputeWorkloadRegistry();
  const engine = new ComputeProtectionEngine(sampler, inventory, new ComputeCgroupManager(), registry);
  const leases = vi.spyOn(registry, 'enforceExpiredLeases');
  const collect = vi.spyOn(inventory, 'collect').mockRejectedValue(new Error('unexpected inventory'));
  const probe = vi.spyOn(capabilities, 'detectComputeCapabilities').mockRejectedValue(new Error('unexpected probes'));
  vi.spyOn(inventory, 'sampleSharedUsage').mockResolvedValue({ cpuMillicores: 1000, memoryBytes: 0 });
  vi.spyOn(cpu, 'cpuStatic').mockResolvedValue({ cores: 4, threads: 8, model: 'test', maxFrequencyMhz: null });
  const limits = { affinityCpus: '0-3', quotaMillicores: null, memoryLimitBytes: null };
  const read = vi.spyOn(capabilities, 'readHostCgroupLimits').mockResolvedValue(limits);
  expect((await engine.evaluateOnce()).productionCpuPct).toBe(35);
  read.mockResolvedValue({ ...limits, quotaMillicores: 2000 });
  expect((await engine.evaluateOnce()).productionCpuPct).toBe(10);
  expect(leases).toHaveBeenCalledTimes(2);
  expect(collect).not.toHaveBeenCalled();
  expect(probe).not.toHaveBeenCalled();
});

it('uses the Docker info response for the default socket and falls back for a missing driver', async () => {
  const socket = env.dockerSocket;
  try {
    env.dockerSocket = '/var/run/docker.sock';
    const info = vi.spyOn(docker, 'dockerGet').mockResolvedValue({ CgroupDriver: 'systemd' });
    const cmd = vi.spyOn(host, 'hostCmd').mockResolvedValue({ code: 0, out: 'cgroupfs\n', err: '' });
    expect((await capabilities.detectComputeCapabilities()).dockerCgroupDriver).toBe('systemd');
    expect(cmd.mock.calls.some(([args]) => args[0] === 'docker')).toBe(false);
    info.mockResolvedValue({});
    expect((await capabilities.detectComputeCapabilities()).dockerCgroupDriver).toBe('cgroupfs');
    expect(cmd.mock.calls.some(([args]) => args[0] === 'docker')).toBe(true);
  } finally {
    env.dockerSocket = socket;
  }
});

it('shares overlapping scans, drops failures and starts fresh after completion', async () => {
  vi.spyOn(fs, 'run').mockResolvedValue(null);
  vi.spyOn(fs, 'read').mockResolvedValue(null);
  vi.spyOn(fs, 'list').mockResolvedValue([]);
  vi.spyOn(host, 'hostCmd').mockResolvedValue({ code: 1, out: '', err: '' });
  vi.spyOn(backup, 'backupHealth').mockResolvedValue({ state: 'ok', value: 'OK' });
  const status = { running: false, containers: 0, running_containers: 0, version: null };
  const scan = vi.spyOn(docker, 'dockerStatus').mockRejectedValueOnce(new Error('scan failed')).mockResolvedValue(status);
  const overview = new Overview({ cpu: { pct: 10 }, rxRate: 0, txRate: 0 } as Sampler);
  const first = overview.build();
  expect(overview.build()).toBe(first);
  await expect(first).rejects.toThrow('scan failed');
  await Promise.all([overview.build(), overview.build()]);
  await overview.build();
  expect(scan).toHaveBeenCalledTimes(3);

  const pending = Promise.withResolvers<typeof status>();
  scan.mockReturnValueOnce(pending.promise);
  const old = overview.build();
  await overview.refresh();
  const fresh = overview.build();
  expect(fresh).not.toBe(old);
  pending.resolve(status);
  await Promise.all([old, fresh]);
  expect(scan).toHaveBeenCalledTimes(5);
});
