// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import {
  renderHaproxyBackendConfig,
  selectReplicaEndpoint,
} from '../../src/modules/compute/services/service-load-balancer.service.js';
import { scoreCandidateNodes } from '../../src/modules/compute/scheduler/shared/scheduler-engine.js';
import type { ComputeNodeSummary, ComputePeerNetworkMetricsView } from '@servix/types';

function makeNode(id: string, isLocal: boolean): ComputeNodeSummary {
  return {
    installationId: id,
    serverName: isLocal ? 'Local A' : 'Peer B',
    roleLabel: isLocal ? 'development' : 'production',
    customRoleLabel: null,
    isLocal,
    peerId: isLocal ? null : `peer-${id}`,
    connectionState: 'online',
    stale: false,
    contributionEnabled: true,
    contributionMode: 'dynamic',
    protectionState: 'normal',
    enforcementSupported: true,
    policyRevision: 1,
    lastUpdatedAt: new Date().toISOString(),
    inventory: {
      installationId: id,
      serverName: id,
      osName: 'Ubuntu',
      kernelVersion: '7.0.0',
      arch: 'x86_64',
      servixVersion: '1.2.0',
      computeProtocolVersion: '1.0',
      collectedAt: new Date().toISOString(),
      telemetryComplete: true,
      cpu: {
        manufacturer: 'Test',
        model: 'x86',
        arch: 'x86_64',
        physicalCores: 8,
        logicalProcessors: 8,
        effectiveMillicores: 8000,
        utilizationPct: isLocal ? 90 : 10,
        loadAvg1: 1,
        loadAvg5: 1,
        loadAvg15: 1,
        psiSomeAvg10: 0,
        frequencyMhz: 3000,
        temperatureCelsius: 40,
        affinityRestricted: false,
        existingQuotaMillicores: null,
      },
      memory: {
        totalBytes: 16 * 1024 ** 3,
        availableBytes: 8 * 1024 ** 3,
        usedBytes: 8 * 1024 ** 3,
        swapTotalBytes: 0,
        swapUsedBytes: 0,
        psiSomeAvg10: 0,
        psiFullAvg10: 0,
        existingLimitBytes: null,
      },
      storagePools: [{ path: '/var/lib/servix/compute', filesystemType: 'ext4', totalBytes: 50 * 1024 ** 3, availableBytes: 40 * 1024 ** 3, usedBytes: 10 * 1024 ** 3, approved: true, mountDevice: '/dev/sda1' }],
      network: { interfacesCount: 1, rxBytesPerSec: 0, txBytesPerSec: 0, utilizationPct: 2 },
      gpus: [],
      capabilities: {
        cgroupsVersion: 'v2',
        cgroupHierarchy: 'unified',
        availableControllers: ['cpu', 'memory', 'io', 'pids'],
        systemdSupported: true,
        systemdVersion: '255',
        cgroupDelegationActive: true,
        psiSupported: true,
        dockerSupported: true,
        dockerIsolationSupported: true,
        kvmSupported: false,
        libvirtSupported: false,
        storageQuotaSupported: false,
        restrictedHostSupported: true,
      },
      unsupportedMetrics: [],
    },
    capacity: {
      physicalCpuMillicores: 8000,
      effectiveCpuMillicores: 8000,
      nonSharedCpuDemandMillicores: isLocal ? 7200 : 800,
      sharedCpuUsageMillicores: 0,
      reservedCpuHeadroomMillicores: 1000,
      maxContributedCpuMillicores: 4000,
      committedCpuMillicores: 0,
      pendingReservedCpuMillicores: 0,
      eligibleCpuMillicores: 4000,
      enforceableCpuMillicores: 4000,
      totalMemoryBytes: 16 * 1024 ** 3,
      availableMemoryBytes: 8 * 1024 ** 3,
      sharedMemoryUsageBytes: 0,
      minAvailableMemoryReserveBytes: 1024 ** 3,
      maxContributedMemoryBytes: 4 * 1024 ** 3,
      committedMemoryBytes: 0,
      pendingReservedMemoryBytes: 0,
      eligibleMemoryBytes: 4 * 1024 ** 3,
      enforceableMemoryBytes: 4 * 1024 ** 3,
      approvedStorageTotalBytes: 50 * 1024 ** 3,
      approvedStorageAvailableBytes: 40 * 1024 ** 3,
      sharedStorageUsageBytes: 0,
      minFreeStorageReserveBytes: 1024 ** 3,
      maxContributedStorageBytes: 10 * 1024 ** 3,
      committedStorageBytes: 0,
      pendingReservedStorageBytes: 0,
      eligibleStorageBytes: 10 * 1024 ** 3,
      activeWorkloadsCount: 0,
      maxConcurrentWorkloads: 4,
      eligible: true,
      reasonCodes: [],
    },
  };
}

describe('Phase 5 Service Load Balancer & Work-Stealing Gate', () => {
  it('routes according to local_preferred, lowest_latency, weighted_health, and skips draining replicas', () => {
    const eps = [
      {
        replicaId: 'rep-local',
        installationId: 'node-a',
        isLocal: true,
        state: 'healthy',
        healthStatus: 'healthy',
        weight: 100,
        activeConnections: 1,
        avgLatencyMs: 5,
        errorCount: 0,
        endpointHost: '127.0.0.1',
        endpointPort: 18081,
      },
      {
        replicaId: 'rep-remote-fast',
        installationId: 'node-b',
        isLocal: false,
        state: 'healthy',
        healthStatus: 'healthy',
        weight: 100,
        activeConnections: 0,
        avgLatencyMs: 2,
        errorCount: 0,
        endpointHost: '10.0.0.2',
        endpointPort: 18082,
      },
      {
        replicaId: 'rep-draining',
        installationId: 'node-c',
        isLocal: false,
        state: 'draining',
        healthStatus: 'healthy',
        weight: 100,
        activeConnections: 0,
        avgLatencyMs: 1,
        errorCount: 0,
        endpointHost: '10.0.0.3',
        endpointPort: 18083,
      },
    ];

    expect(selectReplicaEndpoint(eps, 'local_preferred')?.replicaId).toBe('rep-local');
    expect(selectReplicaEndpoint(eps, 'lowest_latency')?.replicaId).toBe('rep-remote-fast');
    expect(selectReplicaEndpoint([eps[2]!], 'weighted_health')).toBeNull();
    const distHits = new Set(Array.from({ length: 6 }, (_, i) => selectReplicaEndpoint(eps, 'weighted_health', i)?.replicaId));
    expect(distHits.has('rep-local')).toBe(true);
    expect(distHits.has('rep-remote-fast')).toBe(true);
    expect(distHits.has('rep-unhealthy')).toBe(false);

    const cfg = renderHaproxyBackendConfig('inference-api', [
      { id: 'aaaa1111bbbb', endpointHost: '127.0.0.1', endpointPort: 18081, weight: 100, state: 'healthy', healthStatus: 'healthy' },
      { id: 'cccc2222dddd', endpointHost: '10.0.0.3', endpointPort: 18083, weight: 50, state: 'draining', healthStatus: 'healthy' },
    ], '/health');
    expect(cfg).toContain('backend servix_inference-api');
    expect(cfg).toContain('option httpchk GET /health');
    expect(cfg).toContain('server rep_aaaa1111 127.0.0.1:18081 weight 100');
    expect(cfg).toContain('server rep_cccc2222 10.0.0.3:18083 weight 50 check inter 5s fall 3 rise 2 disabled');
  });

  it('enforces network confidence and benefit threshold even on trigger=work_steal', () => {
    const local = makeNode('node-a', true);
    const remote = makeNode('node-b', false);

    const slowNet: ComputePeerNetworkMetricsView = {
      peerId: 'peer-node-b',
      peerInstallationId: 'node-b',
      displayName: 'Peer B',
      connectionClass: 'internet',
      rttMs: 220,
      jitterMs: 30,
      packetLossPct: 2,
      throughputBytesPerSec: 128 * 1024, // 1 Mbps slow WAN
      measurementSource: 'measured',
      networkConfidence: 'measured',
      sampleAgeMs: 1000,
      measuredAt: new Date().toISOString(),
    };

    const stealSlow = scoreCandidateNodes(
      {
        cpuMillicores: 500,
        memoryBytes: 64 * 1024 ** 2,
        storageBytes: 8 * 1024 ** 2,
        runtime: 'docker',
        requiredArch: 'x86_64',
        maxDurationSec: 10,
        priority: 50,
        inputBytes: 8 * 1024 * 1024, // 8 MiB payload -> ~64s transfer > local compute
        capabilities: ['remotely_executable', 'restartable', 'stateless', 'independently_executable'],
        distributionStrategy: 'work_stealable',
        dataLocality: 'any',
        allowedDestinations: [],
        targetInstallationId: 'node-b',
        hopCount: 0,
        trigger: 'work_steal',
      },
      [
        {
          node: local,
          resourceSharingEnabled: true,
          mode: 'balanced_execution',
          consumptionEnabled: true,
          allowedProviders: [],
          localOverloaded: true,
          minEstimatedBenefitMs: 250,
        },
        {
          node: remote,
          resourceSharingEnabled: true,
          mode: 'balanced_execution',
          consumptionEnabled: true,
          allowedProviders: [],
          localOverloaded: true,
          minEstimatedBenefitMs: 250,
          networkMetrics: slowNet,
        },
      ],
    );

    expect(stealSlow.selected).toBeNull();
    expect(stealSlow.all.find((c) => c.installationId === 'node-b')?.eligible).toBe(false);
    expect(stealSlow.all.find((c) => c.installationId === 'node-b')?.rejectionReason).toContain('Estimated remote');
  });
});
