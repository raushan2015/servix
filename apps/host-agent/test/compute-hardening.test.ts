// Author: RAUSHAN KUMAR CHAUDHARY
import * as host from '../src/host-cmd.js';
import { lstat, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { safeRelativePath } from '../src/compute/isolation/artifacts.js';
import * as capabilities from '../src/compute/capabilities/detect.js';
import { ComputeCgroupManager } from '../src/compute/cgroups/cgroup-manager.js';
import { ComputeDiagnosticExecutor } from '../src/compute/diagnostics/executor.js';
import type { ComputeInventoryCollector } from '../src/compute/inventory/collect.js';
import { ComputeProtectionEngine } from '../src/compute/protection/engine.js';
import { computeRoutes } from '../src/compute/routes.js';
import { ComputeWorkloadRegistry } from '../src/compute/runtime/registry.js';
import type { Ctx } from '../src/http.js';
import type { Sampler } from '../src/sampler.js';

function fakeExecutor(runtimeKind: string, ...allocationIds: string[]) {
  const active = new Set(allocationIds);
  return {
    runtimeKind,
    activeCount: () => active.size,
    listActive: () => [...active].map((allocationId) => ({ allocationId, runtimeKind })),
    terminateExecution: vi.fn(async (allocationId: string) => {
      active.delete(allocationId);
      return { ok: true, allocationId, terminated: true, remainingPids: 0, cgroupRemoved: true, workspaceRemoved: true, containerRemoved: true };
    }),
    terminateAll: vi.fn(async () => {
      const count = active.size;
      active.clear();
      return count;
    }),
  };
}

describe('managed workload protection', () => {
  let stateDir: string;
  let cgroups: ComputeCgroupManager;
  beforeEach(async () => {
    stateDir = await mkdtemp(join(tmpdir(), 'servix-hardening-'));
    cgroups = new ComputeCgroupManager({ cgroupfsBaseDir: join(stateDir, 'cgroups'), systemdSliceName: `servix-test${process.pid}.slice` });
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(stateDir, { recursive: true, force: true });
  });

  async function makeEngine(registry: ComputeWorkloadRegistry) {
    const sampler = { cpu: { pct: 1 } } as Sampler;
    const inventory = {
      sampleSharedUsage: async () => ({ cpuMillicores: 0, memoryBytes: 0 }),
      collect: async () => ({ cpu: { effectiveMillicores: 4000 } }),
    } as unknown as ComputeInventoryCollector;
    const engine = new ComputeProtectionEngine(sampler, inventory, cgroups, registry, stateDir);
    await writeFile(join(stateDir, 'compute-protection-state.json'), JSON.stringify({ policy: { approvedStoragePaths: [stateDir] } }));
    // Load the fixture policy before each test arranges its own reconciliation.
    const bootstrap = vi.spyOn(engine, 'reconcileOnStartup').mockResolvedValue({
      reachable: true, orphansFound: 0, orphansCleaned: 0, activeAllocationIds: [], managedCgroupAllocationIds: [], failedCleanups: [],
    });
    vi.spyOn(cgroups, 'resolveParentCgroupDir').mockResolvedValue(null);
    await engine.init();
    bootstrap.mockRestore();
    return engine;
  }

  it('checks every configured critical service in one call and preserves local work if health is uncertain', async () => {
    const docker = fakeExecutor('docker', 'local', 'incoming');
    const handles = docker.listActive;
    docker.listActive = () => handles().map(h => ({ ...h, selfOrigin: h.allocationId === 'local' }));
    const engine = await makeEngine(new ComputeWorkloadRegistry([docker]));
    const services = Array.from({ length: 32 }, (_, i) => 'app-' + i + '.service');
    Object.assign(engine, { policy: { ...Reflect.get(engine, 'policy'), enabled: true, criticalServices: services } });
    const systemctl = vi.spyOn(host, 'hostCmd').mockResolvedValue({
      code: 0, out: 'active\n'.repeat(31) + 'failed\n', err: '',
    });
    const healthy = { productionCpuPct: 10, availableMemoryBytes: 32 * 1024 ** 3,
      cpuPressureAvg10: 0, memoryPressureAvg10: 0, ioPressureAvg10: 0 };
    expect(await engine.evaluateOnce(healthy)).toMatchObject({ state: 'critical', unhealthyServices: [services[31]] });
    expect(systemctl).toHaveBeenCalledWith(['systemctl', 'is-active', '--', ...services], 2000);
    expect(docker.listActive().map(h => h.allocationId)).toEqual(['local']);
    systemctl.mockResolvedValue({ code: 1, out: '', err: 'unavailable' });
    expect(await engine.evaluateOnce(healthy)).toMatchObject({ criticalServicesHealthy: false });
  });

  it('reclaims foreign jobs on local application latency and retains the guard during healthy CPU samples', async () => {
    const docker = fakeExecutor('docker', 'local', 'incoming');
    const handles = docker.listActive;
    docker.listActive = () => handles().map(h => ({ ...h, selfOrigin: h.allocationId === 'local' }));
    const engine = await makeEngine(new ComputeWorkloadRegistry([docker]));
    Object.assign(engine, {
      policy: { ...Reflect.get(engine, 'policy'), enabled: true, maxCpuMillicores: 500, maxStorageBytes: 1000,
        maxMemoryBytes: 1000, maxPids: 60, recoveryStabilizationSec: 15 },
      state: 'normal', lastAppliedEnforcement: { verified: true },
    });
    await engine.syncSharingState({ resourceSharingEnabled: true, configRevision: 2 });
    const spec = { selfOrigin: false, cpuMillicores: 100, memoryBytes: 100, maxStorageBytes: 200, pidsLimit: 10 };
    expect(engine.allowsWorkload(spec as never)).toBe(true);
    await engine.reportLocalLatency();
    expect(docker.listActive().map(h => h.allocationId)).toEqual(['local']);
    await engine.evaluateOnce({ productionCpuPct: 10, availableMemoryBytes: 8 * 1024 ** 3,
      cpuPressureAvg10: 0, memoryPressureAvg10: 0, ioPressureAvg10: 0 });
    expect(engine.getSnapshot().state).toBe('restricted');
    expect(engine.allowsWorkload(spec as never)).toBe(false);
    expect(engine.allowsWorkload({ ...spec, selfOrigin: true } as never)).toBe(true);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16_000);
    expect(engine.allowsWorkload(spec as never)).toBe(true);
  });

  it('never raises a small parent quota when pressure requires throttling', async () => {
    const engine = await makeEngine(new ComputeWorkloadRegistry([]));
    Object.assign(engine, { state: 'normal', currentSharedCpuBudgetMillicores: 500,
      policy: { ...Reflect.get(engine, 'policy'), enabled: true, maxCpuMillicores: 50, minCpuHeadroomPct: 25 } });
    const adjust = vi.spyOn(cgroups, 'adjustParentCpuQuota').mockResolvedValue(true);
    await engine.evaluateOnce({ productionCpuPct: 75, availableMemoryBytes: 8 * 1024 ** 3,
      cpuPressureAvg10: 0, memoryPressureAvg10: 0, ioPressureAvg10: 0 });
    expect(adjust).toHaveBeenCalledWith(50);
  });

  it('reclaims only contributed work and rejects stale sharing revisions', async () => {
    const docker = fakeExecutor('docker', 'local', 'incoming');
    const handles = docker.listActive;
    docker.listActive = () => handles().map((h) => ({ ...h, selfOrigin: h.allocationId === 'local' }));
    const engine = await makeEngine(new ComputeWorkloadRegistry([docker]));
    const result = await engine.syncSharingState({ resourceSharingEnabled: false, configRevision: 3, reclaimActive: true });
    expect(result.terminatedCount).toBe(1);
    expect(docker.listActive().map((h) => h.allocationId)).toEqual(['local']);
    await expect(engine.syncSharingState({ resourceSharingEnabled: true, configRevision: 2 })).rejects.toThrow();
    await expect(engine.syncSharingState({ resourceSharingEnabled: true, configRevision: 3 })).rejects.toThrow();
  });

  it('does not acknowledge a sharing revision that could not be persisted', async () => {
    const engine = await makeEngine(new ComputeWorkloadRegistry([]));
    const file = join(stateDir, 'compute-protection-state.json');
    await rm(file);
    await mkdir(file);
    const revision = { resourceSharingEnabled: true, configRevision: 3 };
    await expect(engine.syncSharingState(revision)).rejects.toThrow();
    expect(engine.allowsWorkload({ selfOrigin: false, expectedConfigRevision: 3 } as never)).toBe(false);
    await rm(file, { recursive: true });
    await expect(engine.syncSharingState(revision)).resolves.toMatchObject(revision);
  });

  it('reports diagnostic and total counts and stops every driver during emergency stop', async () => {
    const diagnostic = fakeExecutor('diagnostic', 'd1');
    const docker = fakeExecutor('docker', 'w1', 'w2');
    const registry = new ComputeWorkloadRegistry([diagnostic]);
    registry.register(docker);
    const protection = await makeEngine(registry);
    vi.spyOn(cgroups, 'applyPolicyLimits').mockResolvedValue({} as Awaited<ReturnType<typeof cgroups.applyPolicyLimits>>);
    expect(protection.getSnapshot()).toMatchObject({ activeDiagnosticCount: 1, activeWorkloadCount: 3 });
    const result = await protection.activateEmergencyStop('test');
    expect(diagnostic.terminateAll).toHaveBeenCalledWith('emergency_stop');
    expect(docker.terminateAll).toHaveBeenCalledWith('emergency_stop');
    expect(result).toMatchObject({ terminatedCount: 3, snapshot: { activeWorkloadCount: 0, emergencyStopActive: true } });
  });

  it('reports remaining cgroups and PIDs after reconciling orphans without touching active allocations', async () => {
    const registry = new ComputeWorkloadRegistry([fakeExecutor('docker', 'live')]);
    const engine = await makeEngine(registry);
    const groups = await Promise.all(['live', 'gone', 'busy'].map(async (allocationId) => {
      const cgroupPath = join(stateDir, allocationId);
      await mkdir(cgroupPath);
      return { allocationId, cgroupPath, pids: allocationId === 'busy' ? [101, 102] : [] };
    }));
    vi.spyOn(cgroups, 'listManagedAllocations').mockImplementation(async () => [...groups]);
    const kill = vi.spyOn(cgroups, 'killAndRemoveAllocation').mockImplementation(async ({ cgroupPath }) => {
      if (cgroupPath === join(stateDir, 'busy')) return { killed: false, remainingPids: 2 };
      if (cgroupPath !== join(stateDir, 'gone')) throw new Error('Attempted to reclaim active allocation');
      await rm(cgroupPath, { recursive: true });
      groups.splice(groups.findIndex((item) => item.cgroupPath === cgroupPath), 1);
      return { killed: true, remainingPids: 0 };
    });
    const report = await engine.reconcileOnStartup();
    expect(report).toMatchObject({
      reachable: true,
      orphansFound: 2,
      orphansCleaned: 1,
      activeAllocationIds: ['live'],
      failedCleanups: [expect.objectContaining({ allocationId: 'busy', remainingPids: 2 })],
    });
    expect([...report.managedCgroupAllocationIds].sort()).toEqual(['busy', 'live']);
    expect(kill).toHaveBeenCalledTimes(2);
  });

  it('applies throttling to the shared parent and reclaims every runtime under critical pressure', async () => {
    const registry = new ComputeWorkloadRegistry([]);
    const engine = await makeEngine(registry);
    vi.spyOn(cgroups, 'resolveParentCgroupDir').mockResolvedValue(null);
    vi.spyOn(cgroups, 'applyPolicyLimits').mockResolvedValue({} as Awaited<ReturnType<typeof cgroups.applyPolicyLimits>>);
    const quota = vi.spyOn(cgroups, 'adjustParentCpuQuota').mockResolvedValue(true);
    await engine.syncPolicy({
      installationId: 'test', enabled: true, emergencyStopActive: false, emergencyStopReason: null,
      protectionMode: 'balanced', maxCpuMillicores: 2000, maxMemoryBytes: 512 * 1024 ** 2,
      maxDiskReadBps: null, maxDiskWriteBps: null, maxPids: 32, minCpuHeadroomPct: 25,
      minAvailableMemoryBytes: 1024, cpuPressureThresholdPct: 100, memoryPressureThresholdPct: 100,
      ioPressureThresholdPct: 100, recoveryStabilizationSec: 1, criticalServices: [],
      approvedStoragePaths: [stateDir], policyRevision: 1,
    });
    const diagnostic = fakeExecutor('diagnostic', 'd1');
    const docker = fakeExecutor('docker', 'w1');
    registry.register(diagnostic);
    registry.register(docker);
    const readings = { availableMemoryBytes: 4096, cpuPressureAvg10: 0, memoryPressureAvg10: 0, ioPressureAvg10: 0, unhealthyServices: [] };
    quota.mockResolvedValueOnce(false);
    const refused = await engine.evaluateOnce({ ...readings, productionCpuPct: 65 });
    expect(refused.state).toBe('restricted');
    expect(refused.throttleActive).toBe(false);
    expect(refused.currentSharedCpuBudgetMillicores).not.toBe(400);
    expect(await engine.evaluateOnce({ ...readings, productionCpuPct: 65 })).toMatchObject({
      state: 'throttling', activeWorkloadCount: 2,
    });
    expect(quota).toHaveBeenCalledWith(400);
    expect(quota).toHaveBeenCalledTimes(2);
    expect(await engine.evaluateOnce({ ...readings, productionCpuPct: 99 })).toMatchObject({
      state: 'critical', activeWorkloadCount: 0, activeDiagnosticCount: 0,
    });
    expect(diagnostic.terminateAll).toHaveBeenCalledWith('protection');
    expect(docker.terminateAll).toHaveBeenCalledWith('protection');
  });

  it('refuses to certify termination of a diagnostic without cleanup evidence', async () => {
    const executor = new ComputeDiagnosticExecutor(cgroups);
    vi.spyOn(cgroups, 'listManagedAllocations').mockRejectedValue(new Error('Cannot inspect cgroups'));
    const result = await executor.terminateExecution('missing', 'user');
    expect(result).toMatchObject({ allocationId: 'missing', ok: false });
  });

  it('includes a preparing diagnostic in emergency stop and waits for its workspace cleanup', async () => {
    vi.spyOn(capabilities, 'detectComputeCapabilities').mockResolvedValue({
      cgroupsVersion: 'v2', cgroupHierarchy: 'cgroupfs_v2',
    } as Awaited<ReturnType<typeof capabilities.detectComputeCapabilities>>);
    const leaf = vi.spyOn(cgroups, 'createLeafCgroup').mockRejectedValue(new Error('Unexpected launch'));
    const executor = new ComputeDiagnosticExecutor(cgroups);
    const allocationId = 'starting';
    const run = executor.runDiagnostic({
      runId: 'test', allocationId, template: 'cpu_quota_verify', runtime: 'restricted_host', cpuMillicores: 100,
      memoryBytes: 32 * 1024 ** 2, storageBytes: 1024, diskReadBps: null, diskWriteBps: null,
      pidsLimit: 4, durationSec: 2, approvedStoragePaths: [stateDir],
    });
    expect(executor.activeCount()).toBe(1);
    const stop = executor.terminateExecution(allocationId, 'emergency_stop');
    const [result, proof] = await Promise.all([run, stop]);
    expect(leaf).not.toHaveBeenCalled();
    expect(executor.activeCount()).toBe(0);
    expect(proof).toMatchObject({
      allocationId, ok: true, terminated: true, remainingPids: 0, cgroupRemoved: true, workspaceRemoved: true, containerRemoved: true,
    });
    await expect(lstat(result.tempDir)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('returns the full failed termination proof through the Unix socket diagnostic route', async () => {
    const executor = new ComputeDiagnosticExecutor(cgroups);
    const proof = {
      ok: false, allocationId: 'busy', terminated: false, remainingPids: 3,
      cgroupRemoved: false, workspaceRemoved: false, containerRemoved: true,
      error: 'Remaining diagnostic processes',
    };
    vi.spyOn(executor, 'terminateExecution').mockResolvedValue(proof);
    const table = computeRoutes({
      inventory: {} as ComputeInventoryCollector,
      cgroups, executor, protection: await makeEngine(new ComputeWorkloadRegistry([executor])),
    });
    const response = await table['POST /v1/compute/diagnostics/terminate']!({ body: { allocationId: 'busy' } } as Ctx);
    expect(response).toEqual(proof);
  });

  it('keeps a zero-PID orphan visible while its cgroup still exists', async () => {
    const engine = await makeEngine(new ComputeWorkloadRegistry([]));
    const cgroupPath = join(stateDir, 'interrupted');
    await mkdir(cgroupPath);
    vi.spyOn(cgroups, 'listManagedAllocations').mockResolvedValue([
      { allocationId: 'interrupted', cgroupPath, pids: [] },
    ]);
    vi.spyOn(cgroups, 'killAndRemoveAllocation').mockResolvedValue({ killed: true, remainingPids: 0 });
    expect(await engine.reconcileOnStartup()).toMatchObject({
      reachable: true,
      orphansFound: 1,
      orphansCleaned: 0,
      managedCgroupAllocationIds: ['interrupted'],
      failedCleanups: [expect.objectContaining({ allocationId: 'interrupted', remainingPids: 0 })],
    });
  });

  it('includes driver-discovered orphans with unresolved workspaces in reconciliation', async () => {
    const docker = {
      ...fakeExecutor('docker'),
      reconcile: vi.fn(async () => [{
        allocationId: 'partial-workload', ok: false, terminated: true, remainingPids: 0,
        containerRemoved: true, cgroupRemoved: true, workspaceRemoved: false, error: 'Workspace is busy',
      }]),
    };
    vi.spyOn(cgroups, 'listManagedAllocations').mockResolvedValue([]);
    const engine = await makeEngine(new ComputeWorkloadRegistry([docker]));
    const report = await engine.reconcileOnStartup();
    expect(docker.reconcile).toHaveBeenCalledOnce();
    expect(report).toMatchObject({
      reachable: true, orphansFound: 1, orphansCleaned: 0,
      failedCleanups: [expect.objectContaining({ allocationId: 'partial-workload', remainingPids: 0 })],
    });
  });
});

it('rejects control characters in artifact paths without rejecting Unicode names', () => {
  expect(safeRelativePath('output/結果.csv')).toBe('output/結果.csv');
  for (const ch of ['\x00', '\n', '\x7f', '\u0085', '\\']) {
    expect(() => safeRelativePath('output/' + ch + 'x')).toThrow();
  }
});
