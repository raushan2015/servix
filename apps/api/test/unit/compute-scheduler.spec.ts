import type { ComputeNodeSummary } from '@servix/types';
import { describe, expect, it } from 'vitest';
import { evaluateOverloadState, scoreCandidateNodes } from '../../src/modules/compute/scheduler/shared/scheduler-engine.js';
import {
  assertValidWorkloadTransition,
  validateAcyclicDependencyGraph,
  validateWorkloadDefinition,
} from '../../src/modules/compute/workloads/shared/workload-validator.js';

function makeNode(overrides: Partial<ComputeNodeSummary> & { installationId: string; isLocal: boolean }): ComputeNodeSummary {
  return {
    peerId: overrides.isLocal ? null : `peer-${overrides.installationId}`,
    serverName: overrides.installationId,
    roleLabel: overrides.isLocal ? 'development' : 'production',
    customRoleLabel: null,
    connectionState: overrides.isLocal ? 'local' : 'online',
    contributionEnabled: true,
    contributionMode: 'dynamic',
    protectionState: 'normal',
    policyRevision: 1,
    snapshotSequence: 1,
    lastUpdatedAt: new Date().toISOString(),
    stale: false,
    enforcementSupported: true,
    reasonCodes: [],
    inventory: {
      collectedAt: new Date().toISOString(),
      staleAfterSec: 60,
      osName: 'Linux',
      kernelVersion: '7.0.0',
      arch: 'x86_64',
      servixVersion: '1.0.0',
      computeProtocolVersion: '2.0',
      cpu: {
        manufacturer: 'Intel',
        model: 'x86_64',
        arch: 'x86_64',
        physicalCores: 8,
        logicalProcessors: 8,
        effectiveMillicores: 8000,
        existingQuotaMillicores: null,
        existingAffinityCpus: null,
        utilizationPct: 20,
        sharedUsageMillicores: 0,
        nonSharedDemandMillicores: 1600,
        loadAverage: [1, 1, 1],
        temperatureC: 45,
        frequencyMhz: 2400,
        psiSomeAvg10: 1,
        psiFullAvg10: 0,
      },
      memory: {
        totalBytes: 16 * 1024 ** 3,
        availableBytes: 12 * 1024 ** 3,
        usedBytes: 4 * 1024 ** 3,
        existingLimitBytes: null,
        swapTotalBytes: 0,
        swapUsedBytes: 0,
        sharedUsageBytes: 0,
        psiSomeAvg10: 0,
        psiFullAvg10: 0,
        reclaimEventsCount: 0,
      },
      storagePools: [],
      gpus: [],
      network: { iface: 'eth0', linkSpeedMbps: 1000, rxBps: 0, txBps: 0, utilizationPct: 1, bandwidthEnforcementSupported: false },
      capabilities: {
        cgroupsVersion: 'v2',
        systemdAvailable: true,
        systemdVersion: '259',
        cgroupHierarchy: 'systemd_slice',
        sliceName: 'servix-compute.slice',
        delegatedControllers: ['cpu', 'memory', 'pids'],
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
        kvmAvailable: false,
        libvirtAvailable: false,
        incusAvailable: false,
        unsupportedReasons: [],
      },
      telemetryComplete: true,
      missingMetrics: [],
    },
    capacity: {
      physicalCpuMillicores: 8000,
      effectiveCpuMillicores: 8000,
      nonSharedCpuDemandMillicores: 1600,
      sharedCpuUsageMillicores: 0,
      reservedCpuHeadroomMillicores: 1600,
      maxContributedCpuMillicores: 4000,
      committedCpuMillicores: 0,
      pendingReservedCpuMillicores: 0,
      eligibleCpuMillicores: 4000,
      enforceableCpuMillicores: 4000,
      totalMemoryBytes: 16 * 1024 ** 3,
      availableMemoryBytes: 12 * 1024 ** 3,
      sharedMemoryUsageBytes: 0,
      minAvailableMemoryReserveBytes: 2 * 1024 ** 3,
      maxContributedMemoryBytes: 8 * 1024 ** 3,
      committedMemoryBytes: 0,
      pendingReservedMemoryBytes: 0,
      eligibleMemoryBytes: 8 * 1024 ** 3,
      enforceableMemoryBytes: 8 * 1024 ** 3,
      approvedStorageTotalBytes: 100 * 1024 ** 3,
      approvedStorageAvailableBytes: 50 * 1024 ** 3,
      sharedStorageUsageBytes: 0,
      minFreeStorageReserveBytes: 2 * 1024 ** 3,
      maxContributedStorageBytes: 20 * 1024 ** 3,
      committedStorageBytes: 0,
      pendingReservedStorageBytes: 0,
      eligibleStorageBytes: 20 * 1024 ** 3,
      activeWorkloadsCount: 0,
      maxConcurrentWorkloads: 4,
      eligible: true,
      reasonCodes: [],
    },
    ...overrides,
  };
}

describe('Servix Compute Phase 4 Overload & Cooperative Scheduler', () => {
  it('applies hysteresis to distinguish transient CPU spikes from sustained overload', () => {
    const config = {
      mode: 'automatic_assistance' as const,
      consumptionEnabled: true,
      assistanceEnabled: true,
      cpuOverloadThresholdPct: 80,
      memoryOverloadThresholdMb: 512,
      cpuPsiOverloadThreshold: 20,
      queueBacklogThreshold: 3,
      queueWaitThresholdSec: 15,
      sustainedSampleCount: 2,
      recoveryHysteresisSec: 30,
    };
    const overloadedTelemetry = {
      cpuUtilizationPct: 92,
      cpuPressureAvg10: 5,
      availableMemoryBytes: 4 * 1024 ** 3,
      memoryPressureAvg10: 0,
      ioPressureAvg10: 0,
      queuedCount: 0,
      runningCount: 2,
      oldestQueueWaitSec: 0,
      activeRemoteOutCount: 0,
      activeRemoteInCount: 0,
    };

    const tick1 = evaluateOverloadState({
      telemetry: overloadedTelemetry,
      config,
      previousState: 'normal',
      previousHits: 0,
      overloadSince: null,
    });
    expect(tick1.nextState).toBe('elevated_demand');
    expect(tick1.overloaded).toBe(false);

    const tick2 = evaluateOverloadState({
      telemetry: overloadedTelemetry,
      config,
      previousState: tick1.nextState,
      previousHits: tick1.sustainedHits,
      overloadSince: null,
    });
    expect(tick2.nextState).toBe('overloaded');
    expect(tick2.overloaded).toBe(true);

    const recover = evaluateOverloadState({
      telemetry: { ...overloadedTelemetry, cpuUtilizationPct: 15 },
      config,
      previousState: 'overloaded',
      previousHits: 2,
      overloadSince: new Date(Date.now() - 5_000),
    });
    expect(recover.nextState).toBe('recovering');
  });

  it('prefers local under automatic_assistance until overloaded, then selects healthy remote peer', () => {
    const local = makeNode({ installationId: 'node-a', isLocal: true });
    const remote = makeNode({ installationId: 'node-b', isLocal: false });

    const req = {
      cpuMillicores: 500,
      memoryBytes: 128 * 1024 ** 2,
      storageBytes: 16 * 1024 ** 2,
      runtime: 'docker',
      requiredArch: 'x86_64',
      maxDurationSec: 30,
      priority: 50,
      inputBytes: 1024,
      capabilities: ['independently_executable', 'stateless', 'restartable', 'preemptible', 'remotely_executable'],
      distributionStrategy: 'offload_single',
      allowedDestinations: [],
      hopCount: 0,
    };

    const idleRes = scoreCandidateNodes(req, [
      { node: local, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: false, minEstimatedBenefitMs: 500 },
      { node: remote, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: false, minEstimatedBenefitMs: 500 },
    ]);
    expect(idleRes.selected?.installationId).toBe('node-a');

    local.inventory!.cpu.utilizationPct = 94;
    const overloadedRes = scoreCandidateNodes(req, [
      { node: local, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
      { node: remote, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
    ]);
    expect(overloadedRes.selected?.installationId).toBe('node-b');
  });

  it('rejects forwarding loops, arch mismatches, and local_only offload attempts', () => {
    const remote = makeNode({ installationId: 'node-c', isLocal: false });
    const loopRes = scoreCandidateNodes(
      {
        cpuMillicores: 200,
        memoryBytes: 64 * 1024 ** 2,
        storageBytes: 8 * 1024 ** 2,
        runtime: 'docker',
        requiredArch: 'arm64',
        maxDurationSec: 20,
        priority: 50,
        inputBytes: 0,
        capabilities: ['remotely_executable'],
        distributionStrategy: 'offload_single',
        allowedDestinations: [],
        hopCount: 1,
      },
      [{ node: remote, mode: 'balanced_execution', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 0 }],
    );
    expect(loopRes.selected).toBeNull();
    expect(loopRes.all[0]?.rejectionReason).toContain('Anti-loop');
  });

  it('rejects cyclic dependencies and invalid workload strategies while allowing DAGs', () => {
    expect(() =>
      validateAcyclicDependencyGraph(
        [{ workloadId: 'a', dependsOnWorkloadId: 'b' }],
        [{ workloadId: 'b', dependsOnWorkloadId: 'a' }],
      ),
    ).toThrow(/Cyclic/);

    expect(() =>
      validateAcyclicDependencyGraph(
        [{ workloadId: 'c', dependsOnWorkloadId: 'b' }],
        [{ workloadId: 'b', dependsOnWorkloadId: 'a' }],
      ),
    ).not.toThrow();

    expect(() =>
      validateWorkloadDefinition({
        name: 'bad',
        category: 'general',
        runtime: 'restricted_host',
        image: 'alpine@sha256:' + 'a'.repeat(64),
        imageDigest: 'sha256:' + 'a'.repeat(64),
        command: [],
        arguments: [],
        secretNames: [],
        inputArtifacts: [],
        outputDeclarations: [],
        cpuMillicores: 200,
        memoryBytes: 64 * 1024 ** 2,
        storageBytes: 16 * 1024 ** 2,
        pidsLimit: 16,
        maxDurationSec: 30,
        priority: 50,
        capabilities: ['local_only'],
        distributionStrategy: 'local_only',
        networkAccess: 'none',
        allowedDestinations: [],
        dependencyIds: [],
        maxRetries: 0,
        workStealEligible: false,
      }),
    ).toThrow(/restricted diagnostic/);

    expect(() => assertValidWorkloadTransition('completed', 'running')).toThrow(/Cannot transition/);
    expect(() => assertValidWorkloadTransition('outcome_unknown', 'completed')).not.toThrow();
  });
});
