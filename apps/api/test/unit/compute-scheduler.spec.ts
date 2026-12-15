// Author: RAUSHAN KUMAR CHAUDHARY
import { submitComputeWorkloadSchema } from '@servix/validation';
import type { ComputeNodeSummary } from '@servix/types';
import { describe, expect, it } from 'vitest';
import { evaluateOverloadState, scoreCandidateNodes } from '../../src/modules/compute/scheduler/shared/scheduler-engine.js';
import {
  assertValidWorkloadTransition,
  canRetryAfterUnknownOutcome,
  isWorkloadRetrySafe,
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
      dataLocality: 'any',
      allowedDestinations: [],
      hopCount: 0,
    };

    const measuredLan = {
      peerId: 'p-b',
      peerInstallationId: 'node-b',
      displayName: 'Remote B',
      connectionClass: 'lan' as const,
      rttMs: 1.5,
      jitterMs: 0.2,
      packetLossPct: 0,
      throughputBytesPerSec: 120 * 1024 * 1024,
      measurementSource: 'measured' as const,
      networkConfidence: 'measured' as const,
      sampleAgeMs: 1000,
      measuredAt: new Date().toISOString(),
    };

    const manualPeer = {
      node: remote, resourceSharingEnabled: true, mode: 'manual' as const, consumptionEnabled: true,
      automaticSchedulingEnabled: false, allowedProviders: [], localOverloaded: true,
      minEstimatedBenefitMs: 500, networkMetrics: measuredLan,
    };
    const manualRequest = { ...req, trigger: 'manual' as const, targetInstallationId: 'node-b' };
    expect(scoreCandidateNodes(manualRequest, [manualPeer]).selected?.installationId).toBe('node-b');
    expect(scoreCandidateNodes(manualRequest, [{ ...manualPeer, consumptionEnabled: false }]).selected).toBeNull();
    expect(scoreCandidateNodes(req, [{ ...manualPeer, automaticSchedulingEnabled: true }]).selected).toBeNull();
    expect(scoreCandidateNodes({ ...manualRequest, trigger: 'plan' },
      [{ ...manualPeer, mode: 'balanced_execution' }]).selected).toBeNull();

    const idleRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: false, minEstimatedBenefitMs: 500 },
      { node: remote, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: false, minEstimatedBenefitMs: 500, networkMetrics: measuredLan },
    ]);
    expect(idleRes.selected?.installationId).toBe('node-a');

    local.inventory!.cpu.utilizationPct = 94;
    const unknownNetRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
      { node: remote, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
    ]);
    expect(unknownNetRes.selected?.installationId).toBe('node-a');
    expect(unknownNetRes.all.find((c) => c.installationId === 'node-b')?.rejectionReason).toContain('confidence');

    const overloadedRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
      { node: remote, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500, networkMetrics: measuredLan },
    ]);
    expect(overloadedRes.selected?.installationId).toBe('node-b');

    // Twice the host capacity cannot accelerate an unchanged 500m container.
    const larger = { ...remote, inventory: { ...remote.inventory!,
      cpu: { ...remote.inventory!.cpu, effectiveMillicores: remote.inventory!.cpu.effectiveMillicores * 2 },
    } };
    const largerRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
      { node: larger, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500, networkMetrics: measuredLan },
    ]);
    expect(largerRes.selected?.estimatedRemoteCompletionMs).toBe(overloadedRes.selected?.estimatedRemoteCompletionMs);

    const sharingDisabledRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: false, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
      { node: remote, resourceSharingEnabled: false, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500 },
    ]);
    expect(sharingDisabledRes.selected?.installationId).toBe('node-a');
    expect(sharingDisabledRes.all.find((c) => c.installationId === 'node-b')?.rejectionReason).toContain('master switch');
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
      [{ node: remote, resourceSharingEnabled: true, mode: 'balanced_execution', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 0 }],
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
        sideEffects: 'unknown',
        idempotent: false,
        duplicateExecutionTolerant: false,
        stateOwnership: 'external_stateful',
        checkpointSupport: 'none',
        preemptionBehavior: 'none',
        dataLocality: 'strict_local',
      }),
    ).toThrow(/restricted diagnostic/);

    expect(() => assertValidWorkloadTransition('completed', 'running')).toThrow(/Cannot transition/);
    expect(() => assertValidWorkloadTransition('outcome_unknown', 'completed')).not.toThrow();
  });

  it('defaults submitted workloads to conservative local-only non-retryable semantics', () => {
    const parsed = submitComputeWorkloadSchema.parse({
      name: 'unknown-job',
      image: 'alpine@sha256:' + 'a'.repeat(64),
      imageDigest: 'sha256:' + 'a'.repeat(64),
    });
    expect(parsed.capabilities).toEqual(['local_only', 'non_preemptible', 'stateful']);
    expect(parsed.distributionStrategy).toBe('local_only');
    expect(parsed.maxRetries).toBe(0);
    expect(parsed.workStealEligible).toBe(false);
    expect(parsed.sideEffects).toBe('unknown');
    expect(parsed.idempotent).toBe(false);
    expect(parsed.duplicateExecutionTolerant).toBe(false);
    expect(parsed.dataLocality).toBe('strict_local');
    expect(isWorkloadRetrySafe(parsed)).toBe(false);
    expect(canRetryAfterUnknownOutcome(parsed)).toBe(false);

    expect(() =>
      validateWorkloadDefinition({
        ...parsed,
        maxRetries: 2,
      }),
    ).toThrow(/restartable\/stateless/);
  });

  it('detects multi-resource overload across IO, memory, storage, and network dimensions', () => {
    const res = evaluateOverloadState({
      telemetry: {
        cpuUtilizationPct: 12,
        cpuPressureAvg10: 0,
        runnableTasks: 1,
        logicalProcessors: 8,
        availableMemoryBytes: 8 * 1024 ** 3,
        memoryPressureAvg10: 22,
        swapUsedPct: 80,
        ioPressureAvg10: 35,
        diskAwaitMs: 95,
        storageLowestFreePct: 5,
        networkUtilizationPct: 92,
        unhealthyServices: [],
        queuedCount: 0,
        runningCount: 1,
        oldestQueueWaitSec: 0,
        activeRemoteOutCount: 0,
        activeRemoteInCount: 0,
      },
      config: {
        resourceSharingEnabled: true,
        mode: 'automatic_assistance',
        consumptionEnabled: true,
        assistanceEnabled: true,
        cpuOverloadThresholdPct: 80,
        memoryOverloadThresholdMb: 512,
        cpuPsiOverloadThreshold: 25,
        memoryPsiOverloadThreshold: 15,
        ioPsiOverloadThreshold: 25,
        networkUtilizationThresholdPct: 85,
        diskLatencyThresholdMs: 50,
        minStorageFreePct: 10,
        queueBacklogThreshold: 3,
        queueWaitThresholdSec: 15,
        sustainedSampleCount: 1,
        recoveryHysteresisSec: 30,
      },
      previousState: 'normal',
      previousHits: 0,
      overloadSince: null,
    });
    expect(res.overloaded).toBe(true);
    expect(res.dimensions).toEqual(expect.arrayContaining(['memory', 'io', 'storage', 'network']));
  });

  it('retains work locally when peer network throughput is slow and offloads when fast LAN yields >=10% gain', () => {
    const local = makeNode({ installationId: 'node-a', isLocal: true });
    local.inventory!.cpu.utilizationPct = 92;
    const remote = makeNode({ installationId: 'node-b', isLocal: false });

    const req = {
      cpuMillicores: 500,
      memoryBytes: 64 * 1024 ** 2,
      storageBytes: 32 * 1024 ** 2,
      runtime: 'docker',
      requiredArch: 'x86_64',
      maxDurationSec: 20,
      priority: 50,
      inputBytes: 8 * 1024 * 1024,
      expectedOutputBytes: 1024,
      capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'],
      distributionStrategy: 'offload_single',
      dataLocality: 'any',
      allowedDestinations: [],
      hopCount: 0,
    };

    // Slow WAN (200 KB/s, 250ms RTT) -> transfer takes ~40s, so local (~10s) wins!
    const slowRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500, minEstimatedImprovementPct: 10 },
      {
        node: remote,
        resourceSharingEnabled: true,
        mode: 'automatic_assistance',
        consumptionEnabled: true,
        allowedProviders: [],
        localOverloaded: true,
        minEstimatedBenefitMs: 500,
        minEstimatedImprovementPct: 10,
        networkMetrics: {
          peerId: 'p-b',
          peerInstallationId: 'node-b',
          displayName: 'Remote B',
          connectionClass: 'internet',
          rttMs: 250,
          jitterMs: 30,
          packetLossPct: 0,
          throughputBytesPerSec: 200 * 1024,
          measurementSource: 'measured',
          measuredAt: new Date().toISOString(),
        },
      },
    ]);
    expect(slowRes.selected?.installationId).toBe('node-a');
    expect(slowRes.all.find((c) => c.installationId === 'node-b')?.rejectionReason).toContain('requires >= 10%');

    // Fast LAN (100 MB/s, 1ms RTT, cached inputs) -> remote wins cleanly!
    const fastRes = scoreCandidateNodes(req, [
      { node: local, resourceSharingEnabled: true, mode: 'automatic_assistance', consumptionEnabled: true, allowedProviders: [], localOverloaded: true, minEstimatedBenefitMs: 500, minEstimatedImprovementPct: 10 },
      {
        node: remote,
        resourceSharingEnabled: true,
        mode: 'automatic_assistance',
        consumptionEnabled: true,
        allowedProviders: [],
        localOverloaded: true,
        minEstimatedBenefitMs: 500,
        minEstimatedImprovementPct: 10,
        cachedInputBytes: 8 * 1024 * 1024,
        imageCachedOnPeer: true,
        networkMetrics: {
          peerId: 'p-b',
          peerInstallationId: 'node-b',
          displayName: 'Remote B',
          connectionClass: 'lan',
          rttMs: 1,
          jitterMs: 0.2,
          packetLossPct: 0,
          throughputBytesPerSec: 100 * 1024 * 1024,
          measurementSource: 'measured',
          measuredAt: new Date().toISOString(),
        },
      },
    ]);
    expect(fastRes.selected?.installationId).toBe('node-b');
  });
});
