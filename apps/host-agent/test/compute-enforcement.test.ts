// Author: RAUSHAN KUMAR CHAUDHARY
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { detectComputeCapabilities } from '../src/compute/capabilities/detect.js';
import { ComputeCgroupManager } from '../src/compute/cgroups/cgroup-manager.js';
import { ComputeDiagnosticExecutor } from '../src/compute/diagnostics/executor.js';
import { ComputeInventoryCollector } from '../src/compute/inventory/collect.js';
import { ComputeProtectionEngine } from '../src/compute/protection/engine.js';
import { hostCmd } from '../src/host-cmd.js';
import { History } from '../src/history.js';
import { Overview } from '../src/overview.js';
import { Sampler } from '../src/sampler.js';

const dockerAvailable = (await detectComputeCapabilities()).dockerIsolationSupported;
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;

describe('Servix Compute capability detection', () => {
  it('detects real Linux cgroups v2 controllers, systemd, and PSI support', async () => {
    const caps = await detectComputeCapabilities();
    expect(caps.cgroupsVersion).toBe('v2');
    expect(caps.delegatedControllers).toContain('cpu');
    expect(caps.delegatedControllers).toContain('memory');
    expect(caps.delegatedControllers).toContain('pids');
    expect(caps.networkBandwidthSupported).toBe(false);
    expect(caps.psiSupported).toBe(true);
  });
});

describe.skipIf(!isRoot)('Servix Compute OS enforcement & local production protection', () => {
  let stateDir = '';
  let workspaceBase = '';
  let cgroups: ComputeCgroupManager;
  let executor: ComputeDiagnosticExecutor;
  let protection: ComputeProtectionEngine;

  beforeAll(async () => {
    stateDir = await mkdtemp(join(tmpdir(), 'servix-compute-state-'));
    workspaceBase = await mkdtemp(join(tmpdir(), 'servix-compute-ws-'));
    // The restricted diagnostic runs as nobody and needs traversal to its own 0700 directory.
    await chmod(workspaceBase, 0o711);
    cgroups = new ComputeCgroupManager({
      cgroupfsBaseDir: `/sys/fs/cgroup/servix-test-${process.pid}`,
      systemdSliceName: `servix-test${process.pid}.slice`,
    });
    const history = new History(5_000, stateDir);
    const sampler = new Sampler(history);
    await sampler.tick();
    const overview = new Overview(sampler);
    const inventory = new ComputeInventoryCollector(overview, sampler);
    executor = new ComputeDiagnosticExecutor(cgroups);
    protection = new ComputeProtectionEngine(sampler, inventory, cgroups, executor, stateDir);
    await writeFile(join(stateDir, 'compute-protection-state.json'), JSON.stringify({ policy: { approvedStoragePaths: [workspaceBase] } }));
    await protection.init();
  }, 45_000);

  afterAll(async () => {
    protection.stopLoop();
    await executor.terminateAll('emergency_stop').catch(() => undefined);
    if (cgroups && (await detectComputeCapabilities()).cgroupHierarchy === 'systemd_slice') {
      const stopped = await hostCmd(['systemctl', 'stop', cgroups.systemdSliceName], 5_000);
      expect(stopped.code).toBe(0);
    }
    await rm(stateDir, { recursive: true, force: true }).catch(() => undefined);
    await rm(workspaceBase, { recursive: true, force: true }).catch(() => undefined);
  });

  it('verifies aggregate limits against the active kernel hierarchy, including swap and tasks', async () => {
    const result = await cgroups.applyPolicyLimits({
      enabled: true, policyRevision: 14, maxCpuMillicores: 1500, maxMemoryBytes: 256 * 1024 ** 2,
      maxDiskReadBps: null, maxDiskWriteBps: null, maxPids: 80, approvedStoragePaths: [workspaceBase],
    });
    expect(result).toMatchObject({
      verified: true, cpuQuotaMillicores: 1500, cpuWeight: 50,
      memoryMaxBytes: 256 * 1024 ** 2, memorySwapMaxBytes: 0, pidsMax: 80,
    });
  });

  it('cannot certify a kernel CPU limit above the requested budget', async () => {
    const policy = {
      enabled: true, maxMemoryBytes: 256 * 1024 ** 2, maxDiskReadBps: null,
      maxDiskWriteBps: null, maxPids: 80, approvedStoragePaths: [workspaceBase],
    };
    try {
      const result = await cgroups.applyPolicyLimits({ ...policy, policyRevision: 15, maxCpuMillicores: 50 });
      expect(result).toMatchObject({ verified: true, cpuQuotaMillicores: 50 });
    } finally {
      // Later diagnostics need room to exercise their own per-workload quotas.
      const restored = await cgroups.applyPolicyLimits({ ...policy, policyRevision: 16, maxCpuMillicores: 1500 });
      expect(restored).toMatchObject({ verified: true, cpuQuotaMillicores: 1500 });
    }
  });

  it('enforces CPU quota (cpu.max) on a bounded diagnostic workload and cleans up', async () => {
    const res = await executor.runDiagnostic({
      runId: 'test-cpu-1',
      allocationId: `cpu-${process.pid}`,
      template: 'cpu_quota_verify',
      runtime: 'restricted_host',
      cpuMillicores: 400,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      diskReadBps: null,
      diskWriteBps: null,
      pidsLimit: 16,
      durationSec: 3,
      approvedStoragePaths: [workspaceBase],
    });
    expect(res.cleanupStatus).toBe('verified');
    expect(res.status, JSON.stringify([res.errorMessage, res.measurements])).toBe('passed');
    expect(res.errorMessage).toBeNull();
    expect(res.appliedLimits.cpuMillicores).toBe(400);
    expect(Number(res.measurements.iterations)).toBeGreaterThan(0);
    expect(Number(res.measurements.effectiveCpuMillicores)).toBeLessThanOrEqual(620);
  }, 20_000);

  it.runIf(dockerAvailable)('reads CPU use and limits from the Docker diagnostic cgroup', async () => {
    const res = await executor.runDiagnostic({
      runId: 'test-docker-cpu', allocationId: `docker-cpu-${process.pid}`, template: 'cpu_quota_verify',
      runtime: 'docker', cpuMillicores: 250, memoryBytes: 96 * 1024 ** 2,
      storageBytes: 16 * 1024 ** 2, diskReadBps: null, diskWriteBps: null, pidsLimit: 16, durationSec: 3,
      approvedStoragePaths: [workspaceBase],
    });
    expect(res.cleanupStatus).toBe('verified');
    expect(res.status, JSON.stringify([res.errorMessage, res.measurements])).toBe('passed');
    expect(res.appliedLimits).toMatchObject({ cpuMillicores: 250, pidsMax: 16, memoryMaxBytes: 96 * 1024 ** 2 });
    expect(Number(res.measurements.cpuUsageUsec)).toBeGreaterThan(0);
  }, 25_000);

  it('enforces memory limit (memory.max / memory.high / swap=0) and releases cleanly', async () => {
    const res = await executor.runDiagnostic({
      runId: 'test-mem-1',
      allocationId: `mem-${process.pid}`,
      template: 'memory_limit_verify',
      runtime: 'restricted_host',
      cpuMillicores: 1000,
      memoryBytes: 64 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      diskReadBps: null,
      diskWriteBps: null,
      pidsLimit: 16,
      durationSec: 5,
      approvedStoragePaths: [workspaceBase],
    });
    expect(res.cleanupStatus).toBe('verified');
    expect(res.appliedLimits.memoryMaxBytes).toBe(64 * 1024 * 1024);
    expect(res.appliedLimits.memorySwapMaxBytes).toBe(0);
    expect(Number(res.measurements.memoryHighEvents) + Number(res.measurements.memoryOomKillEvents)).toBeGreaterThan(0);
    expect(res.status, JSON.stringify([res.errorMessage, res.measurements])).toBe('passed');
  }, 20_000);

  it('enforces pids.max process limit without host impact', async () => {
    const res = await executor.runDiagnostic({
      runId: 'test-pids-1',
      allocationId: `pids-${process.pid}`,
      template: 'pids_limit_verify',
      runtime: 'restricted_host',
      cpuMillicores: 1000,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      diskReadBps: null,
      diskWriteBps: null,
      pidsLimit: 6,
      durationSec: 4,
      approvedStoragePaths: [workspaceBase],
    });
    expect(res.cleanupStatus).toBe('verified');
    expect(res.appliedLimits.pidsMax).toBe(6);
    expect(Number(res.measurements.spawnRejectedCount)).toBeGreaterThan(0);
    expect(res.status, JSON.stringify([res.errorMessage, res.measurements])).toBe('passed');
  }, 20_000);

  it('runs bounded disk I/O diagnostic inside isolated workspace and cleans up', async () => {
    const res = await executor.runDiagnostic({
      runId: 'test-io-1',
      allocationId: `io-${process.pid}`,
      template: 'disk_io_verify',
      runtime: 'restricted_host',
      cpuMillicores: 1000,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 16 * 1024 * 1024,
      diskReadBps: 50 * 1024 * 1024,
      diskWriteBps: 50 * 1024 * 1024,
      pidsLimit: 16,
      durationSec: 5,
      approvedStoragePaths: [workspaceBase],
    });
    expect(res.cleanupStatus).toBe('verified');
    expect(res.status, JSON.stringify([res.errorMessage, res.measurements])).toBe('passed');
    expect(Number(res.measurements.writtenBytes)).toBe(16 * 1024 * 1024);
  }, 20_000);

  it('supports dynamic CPU throttling and emergency stop termination + cleanup', async () => {
    const throttle = await executor.runDiagnostic({
      runId: 'test-thr-1',
      allocationId: `thr-${process.pid}`,
      template: 'dynamic_throttle_verify',
      runtime: 'restricted_host',
      cpuMillicores: 1000,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      diskReadBps: null,
      diskWriteBps: null,
      pidsLimit: 16,
      durationSec: 4,
      approvedStoragePaths: [workspaceBase],
    });
    expect(throttle.status).toBe('passed');
    expect(throttle.measurements.dynamicThrottleAppliedMillicores).toBe(500);
    expect(throttle.cleanupStatus).toBe('verified');

    const estop = await executor.runDiagnostic({
      runId: 'test-estop-1',
      allocationId: `estop-${process.pid}`,
      template: 'emergency_stop_verify',
      runtime: 'restricted_host',
      cpuMillicores: 1000,
      memoryBytes: 128 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      diskReadBps: null,
      diskWriteBps: null,
      pidsLimit: 16,
      durationSec: 6,
      approvedStoragePaths: [workspaceBase],
    });
    expect(estop.status).toBe('passed');
    expect(estop.cleanupStatus).toBe('verified');
  }, 30_000);

  it('transitions autonomous protection engine through throttling, critical, recovering, and emergency stop offline', async () => {
    await protection.syncPolicy({
      installationId: 'test-node',
      enabled: true,
      emergencyStopActive: false,
      emergencyStopReason: null,
      protectionMode: 'balanced',
      maxCpuMillicores: 2000,
      maxMemoryBytes: 512 * 1024 * 1024,
      maxDiskReadBps: null,
      maxDiskWriteBps: null,
      maxPids: 32,
      minCpuHeadroomPct: 25,
      minAvailableMemoryBytes: 512 * 1024 * 1024,
      cpuPressureThresholdPct: 95,
      memoryPressureThresholdPct: 95,
      ioPressureThresholdPct: 95,
      recoveryStabilizationSec: 1,
      criticalServices: [],
      approvedStoragePaths: [workspaceBase],
      policyRevision: 2,
    });

    const norm = await protection.evaluateOnce({
      productionCpuPct: 10,
      availableMemoryBytes: 8 * 1024 ** 3,
      cpuPressureAvg10: 0.1,
      memoryPressureAvg10: 0.1,
      ioPressureAvg10: 0.1,
      unhealthyServices: [],
    });
    if (norm.state === 'recovering') {
      await new Promise((r) => setTimeout(r, 1100));
      const norm2 = await protection.evaluateOnce({
        productionCpuPct: 10,
        availableMemoryBytes: 8 * 1024 ** 3,
        cpuPressureAvg10: 0.1,
        memoryPressureAvg10: 0.1,
        ioPressureAvg10: 0.1,
        unhealthyServices: [],
      });
      expect(norm2.state).toBe('normal');
    } else {
      expect(norm.state).toBe('normal');
    }

    const thr = await protection.evaluateOnce({
      productionCpuPct: 65,
      availableMemoryBytes: 8 * 1024 ** 3,
      cpuPressureAvg10: 2,
      memoryPressureAvg10: 0.1,
      ioPressureAvg10: 0.1,
      unhealthyServices: [],
    });
    expect(thr.state).toBe('throttling');
    expect(thr.throttleActive).toBe(true);

    const crit = await protection.evaluateOnce({
      productionCpuPct: 92,
      availableMemoryBytes: 200 * 1024 * 1024,
      cpuPressureAvg10: 98,
      memoryPressureAvg10: 98,
      ioPressureAvg10: 10,
      unhealthyServices: [],
    });
    expect(crit.state).toBe('critical');

    const rec = await protection.evaluateOnce({
      productionCpuPct: 10,
      availableMemoryBytes: 8 * 1024 ** 3,
      cpuPressureAvg10: 0.1,
      memoryPressureAvg10: 0.1,
      ioPressureAvg10: 0.1,
      unhealthyServices: [],
    });
    expect(rec.state).toBe('recovering');

    // Emergency stop must persist and never clear automatically
    const stopped = await protection.activateEmergencyStop('Unit test emergency stop');
    expect(stopped.snapshot.state).toBe('emergency_stop');
    const stillStopped = await protection.evaluateOnce({
      productionCpuPct: 5,
      availableMemoryBytes: 8 * 1024 ** 3,
      cpuPressureAvg10: 0,
      memoryPressureAvg10: 0,
      ioPressureAvg10: 0,
      unhealthyServices: [],
    });
    expect(stillStopped.state).toBe('emergency_stop');

    await protection.clearEmergencyStop();
  }, 20_000);
});
