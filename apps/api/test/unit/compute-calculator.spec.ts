// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeNodeHardwareInventory, ComputeNodeSummary } from '@servix/types';
import { describe, expect, it } from 'vitest';
import {
  buildAggregatePool,
  calculateCapacityBreakdown,
  isScheduleWindowActive,
  localWorkloadLimit,
  type PolicyCalcInput,
} from '../../src/modules/compute/shared/compute-calculator.js';

const GiB = 1024 ** 3;

function baseInventory(overrides: Partial<ComputeNodeHardwareInventory> = {}): ComputeNodeHardwareInventory {
  return {
    collectedAt: new Date().toISOString(),
    staleAfterSec: 30,
    osName: 'Ubuntu 26.04',
    kernelVersion: '7.0.0',
    arch: 'x64',
    servixVersion: '1.0.400',
    computeProtocolVersion: '1.0',
    cpu: {
      manufacturer: 'AMD',
      model: 'EPYC',
      arch: 'x64',
      physicalCores: 16,
      logicalProcessors: 32,
      effectiveMillicores: 32_000,
      existingQuotaMillicores: null,
      existingAffinityCpus: null,
      utilizationPct: 15,
      sharedUsageMillicores: 0,
      nonSharedDemandMillicores: 4_800,
      loadAverage: [0.5, 0.4, 0.3],
      temperatureC: 48,
      frequencyMhz: 3200,
      psiSomeAvg10: 0.2,
      psiFullAvg10: 0,
    },
    memory: {
      totalBytes: 64 * GiB,
      availableBytes: 52 * GiB,
      usedBytes: 12 * GiB,
      existingLimitBytes: null,
      swapTotalBytes: 8 * GiB,
      swapUsedBytes: 0,
      sharedUsageBytes: 0,
      psiSomeAvg10: 0.1,
      psiFullAvg10: 0,
      reclaimEventsCount: 0,
    },
    storagePools: [
      {
        id: 'ext4:259:2',
        mountPoint: '/',
        device: '/dev/nvme0n1p2',
        fsId: '259:2',
        fsType: 'ext4',
        diskKind: 'nvme',
        totalBytes: 500 * GiB,
        availableBytes: 300 * GiB,
        usedBytes: 200 * GiB,
        sharedUsageBytes: 0,
        readBps: null,
        writeBps: null,
        quotaSupported: false,
        quotaMechanism: null,
        approved: true,
      },
    ],
    gpus: [],
    network: {
      iface: 'eth0',
      linkSpeedMbps: 10_000,
      rxBps: 1000,
      txBps: 1000,
      utilizationPct: 0.1,
      bandwidthEnforcementSupported: false,
    },
    capabilities: {
      cgroupsVersion: 'v2',
      systemdAvailable: true,
      systemdVersion: '259',
      cgroupHierarchy: 'systemd_slice',
      sliceName: 'servix-compute.slice',
      delegatedControllers: ['cpuset', 'cpu', 'io', 'memory', 'pids'],
      cpuQuotaSupported: true,
      cpuWeightSupported: true,
      cpusetSupported: true,
      memoryMaxSupported: true,
      memoryHighSupported: true,
      memorySwapMaxSupported: true,
      ioMaxSupported: true,
      pidsMaxSupported: true,
      psiSupported: true,
      storageQuotaSupported: false,
      networkBandwidthSupported: false,
      restrictedHostSupported: true,
      dockerAvailable: true,
      dockerCgroupDriver: 'systemd',
      dockerIsolationSupported: true,
      kvmAvailable: true,
      libvirtAvailable: true,
      incusAvailable: false,
      unsupportedReasons: [],
    },
    telemetryComplete: true,
    missingMetrics: [],
    ...overrides,
  };
}

function basePolicy(overrides: Partial<PolicyCalcInput> = {}): PolicyCalcInput {
  return {
    enabled: true,
    mode: 'dynamic',
    maxCpuMillicores: 12_800,
    maxMemoryBytes: 24 * GiB,
    maxStorageBytes: 100 * GiB,
    minCpuHeadroomPct: 25,
    minAvailableMemoryBytes: 4 * GiB,
    minFreeStorageBytes: 20 * GiB,
    maxConcurrentWorkloads: 4,
    scheduleTimezone: 'UTC',
    scheduleWindows: [],
    emergencyStopActive: false,
    policyRevision: 1,
    lastAppliedRevision: 1,
    enforcementVerified: true,
    ...overrides,
  };
}

const zeroCommitted = {
  committedCpuMillicores: 0,
  pendingCpuMillicores: 0,
  committedMemoryBytes: 0,
  pendingMemoryBytes: 0,
  committedStorageBytes: 0,
  pendingStorageBytes: 0,
  activeWorkloadsCount: 0,
};

describe('Compute capacity calculator & aggregate pool', () => {
  it('reserves actual production CPU demand even under a fixed ceiling', () => {
    const inventory = baseInventory();
    inventory.cpu.nonSharedDemandMillicores = 23000;
    const capacity = calculateCapacityBreakdown({
      policy: basePolicy({ mode: 'fixed', minCpuHeadroomPct: 25 }), inventory,
      committed: { ...zeroCommitted, pendingCpuMillicores: 250 }, protectionState: 'normal',
    });
    expect(capacity.eligibleCpuMillicores).toBe(750);
  });

  it('does not credit orphan usage as available RAM or storage', () => {
    const inventory = baseInventory();
    inventory.memory.sharedUsageBytes = 6 * GiB;
    inventory.memory.availableBytes = 5 * GiB;
    inventory.storagePools[0]!.sharedUsageBytes = 6 * GiB;
    inventory.storagePools[0]!.availableBytes = 5 * GiB;
    const capacity = calculateCapacityBreakdown({
      policy: basePolicy({ minAvailableMemoryBytes: 4 * GiB, minFreeStorageBytes: 4 * GiB }), inventory,
      committed: { ...zeroCommitted, committedMemoryBytes: GiB, committedStorageBytes: GiB }, protectionState: 'normal',
    });
    expect(capacity.eligibleMemoryBytes).toBe(GiB);
    expect(capacity.eligibleStorageBytes).toBe(GiB);
  });

  it('computes eligible CPU, memory, and storage without overcommitment', () => {
    // 32000m effective, 4800m prod demand (15%), 8000m headroom (25%) -> 19200m available -> capped by 12800m policy
    const res = calculateCapacityBreakdown({
      policy: basePolicy(),
      inventory: baseInventory(),
      committed: zeroCommitted,
      protectionState: 'normal',
    });
    expect(res.eligible).toBe(true);
    expect(res.reasonCodes).toEqual([]);
    expect(res.eligibleCpuMillicores).toBe(12_800);
    expect(res.eligibleMemoryBytes).toBe(24 * GiB);
    expect(res.eligibleStorageBytes).toBe(100 * GiB);
  });

  it('does not double-subtract running shared CPU and accounts for committed + pending', () => {
    const inv = baseInventory();
    // Total host CPU = 25% (8000m), but 3200m is shared cgroup usage, so non-shared is still 4800m!
    inv.cpu.utilizationPct = 25;
    inv.cpu.sharedUsageMillicores = 3_200;
    inv.cpu.nonSharedDemandMillicores = 4_800;

    const res = calculateCapacityBreakdown({
      policy: basePolicy({ maxCpuMillicores: 20_000 }),
      inventory: inv,
      committed: {
        ...zeroCommitted,
        committedCpuMillicores: 4_000,
        pendingCpuMillicores: 2_000,
        activeWorkloadsCount: 1,
      },
      protectionState: 'normal',
    });
    // Available after prod + headroom = 32000 - 4800 - 8000 = 19200; minus 6000 committed/pending = 13200
    expect(res.eligibleCpuMillicores).toBe(13_200);
  });

  it('never counts swap as ordinary available RAM', () => {
    const inv = baseInventory();
    inv.memory.availableBytes = 5 * GiB;
    inv.memory.swapTotalBytes = 64 * GiB; // huge swap must NOT inflate available RAM
    const res = calculateCapacityBreakdown({
      policy: basePolicy({ minAvailableMemoryBytes: 4 * GiB, maxMemoryBytes: 32 * GiB }),
      inventory: inv,
      committed: zeroCommitted,
      protectionState: 'normal',
    });
    expect(res.eligibleMemoryBytes).toBe(1 * GiB);
  });

  it('returns zero eligible capacity with structured reason codes on disabled, emergency stop, stale telemetry, or unsupported OS', () => {
    const disabled = calculateCapacityBreakdown({
      policy: basePolicy({ enabled: false, mode: 'disabled' }),
      inventory: baseInventory(),
      committed: zeroCommitted,
      protectionState: 'disabled',
    });
    expect(disabled.eligible).toBe(false);
    expect(disabled.eligibleCpuMillicores).toBe(0);
    expect(disabled.reasonCodes).toContain('CONTRIBUTION_DISABLED');

    const stopped = calculateCapacityBreakdown({
      policy: basePolicy({ emergencyStopActive: true }),
      inventory: baseInventory(),
      committed: zeroCommitted,
      protectionState: 'emergency_stop',
    });
    expect(stopped.eligibleCpuMillicores).toBe(0);
    expect(stopped.reasonCodes).toContain('EMERGENCY_STOP_ACTIVE');

    const stale = calculateCapacityBreakdown({
      policy: basePolicy(),
      inventory: baseInventory({ collectedAt: new Date(Date.now() - 120_000).toISOString() }),
      committed: zeroCommitted,
      protectionState: 'normal',
    });
    expect(stale.eligibleCpuMillicores).toBe(0);
    expect(stale.reasonCodes).toContain('TELEMETRY_STALE');

    const v1Inv = baseInventory();
    v1Inv.capabilities.cgroupsVersion = 'v1';
    const unsupported = calculateCapacityBreakdown({
      policy: basePolicy(),
      inventory: v1Inv,
      committed: zeroCommitted,
      protectionState: 'normal',
    });
    expect(unsupported.eligibleCpuMillicores).toBe(0);
    expect(unsupported.reasonCodes).toContain('UNSUPPORTED_ENFORCEMENT');
  });

  it('evaluates scheduled contribution windows in destination IANA timezone including overnight spans', () => {
    const windows = [{ daysOfWeek: [1], startTime: '22:00', endTime: '06:00' }]; // Monday 22:00 -> Tuesday 06:00
    // 2026-12-07 is Monday; 23:00 UTC = Tuesday 08:00 Asia/Tokyo, Monday 23:00 UTC
    const mon23Utc = new Date('2026-12-07T23:00:00Z');
    const tue04Utc = new Date('2026-12-08T04:00:00Z');
    const tue10Utc = new Date('2026-12-08T10:00:00Z');
    expect(isScheduleWindowActive(windows, 'UTC', mon23Utc)).toBe(true);
    expect(isScheduleWindowActive(windows, 'UTC', tue04Utc)).toBe(true);
    expect(isScheduleWindowActive(windows, 'UTC', tue10Utc)).toBe(false);
    // In Asia/Tokyo (+9), mon23Utc is Tuesday 08:00 (outside 22:00..06:00)
    expect(isScheduleWindowActive(windows, 'Asia/Tokyo', mon23Utc)).toBe(false);
  });

  it('deduplicates aggregate pool nodes, excludes stale/offline capacity, and computes capacity-weighted CPU', () => {
    const cap1 = calculateCapacityBreakdown({
      policy: basePolicy(),
      inventory: baseInventory(),
      committed: zeroCommitted,
      protectionState: 'normal',
    });
    const n1: ComputeNodeSummary = {
      installationId: 'node-1',
      peerId: null,
      isLocal: true,
      serverName: 'Dev',
      roleLabel: 'development',
      customRoleLabel: null,
      connectionState: 'local',
      contributionEnabled: true,
      contributionMode: 'dynamic',
      protectionState: 'normal',
      policyRevision: 1,
      snapshotSequence: 1,
      lastUpdatedAt: new Date().toISOString(),
      stale: false,
      inventory: baseInventory(),
      capacity: cap1,
      enforcementSupported: true,
      reasonCodes: [],
    };
    const inv2 = baseInventory();
    inv2.cpu.effectiveMillicores = 8_000;
    inv2.cpu.utilizationPct = 50;
    const n2: ComputeNodeSummary = {
      ...n1,
      installationId: 'node-2',
      peerId: 'peer-2',
      isLocal: false,
      serverName: 'Prod',
      connectionState: 'online',
      inventory: inv2,
      capacity: { ...cap1, eligibleCpuMillicores: 4_000 },
    };
    const n2Dup: ComputeNodeSummary = { ...n2, serverName: 'Prod-Old', lastUpdatedAt: '2020-01-01T00:00:00Z' };
    const n3Offline: ComputeNodeSummary = {
      ...n1,
      installationId: 'node-3',
      isLocal: false,
      serverName: 'Backup',
      connectionState: 'offline',
      stale: true,
      capacity: { ...cap1, eligibleCpuMillicores: 9_999 },
    };

    const pool = buildAggregatePool('node-1', [n1, n2, n2Dup, n3Offline]);
    expect(pool.nodes).toHaveLength(3);
    expect(pool.onlineNodeCount).toBe(2);
    expect(pool.unavailableNodeCount).toBe(1);
    // Offline node-3's 9999m must be excluded!
    expect(pool.totalEligibleCpuMillicores).toBe(12_800 + 4_000);
    // Weighted CPU: (32000*15% + 8000*50%) / (32000 + 8000) = (4800 + 4000) / 40000 = 22.0%
    expect(pool.weightedCpuUtilizationPct).toBe(22);
  });
});

it('caps planning and dispatch at the same configured local concurrency', () => {
  expect(localWorkloadLimit('2')).toBe(2);
  expect(localWorkloadLimit('0')).toBe(4);
  expect(localWorkloadLimit('1.5')).toBe(4);
  expect(localWorkloadLimit('bad')).toBe(4);
});
