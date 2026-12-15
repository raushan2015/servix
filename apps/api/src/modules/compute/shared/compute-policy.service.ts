// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { currentActor } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { lockReservation } from '../reservations/reservation-access.js';
import { activeAllocationStates, finishCleanup, needsCleanup, terminateAllocation, type CleanupOutcome } from '../reservations/reservation-cleanup.js';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { ComputeContributionPolicy } from '@servix/database';
import type {
  ComputeAppliedEnforcementStatus,
  ComputeCapacityAdvertisement,
  ComputeNodeHardwareInventory,
  ComputeProtectionState,
} from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { calculateCapacityBreakdown, type CommittedResources } from './compute-calculator.js';
import { EMPTY_ENFORCEMENT_STATUS, mapPolicy } from './compute-mapper.js';

const reconciliationReport = z.object({
  reachable: z.literal(true),
  orphansFound: z.number().int().nonnegative(),
  orphansCleaned: z.number().int().nonnegative(),
  activeAllocationIds: z.array(z.string()),
  managedCgroupAllocationIds: z.array(z.string()),
  failedCleanups: z.array(z.object({ allocationId: z.string(), remainingPids: z.number().int(), error: z.string().optional() })),
});

interface HostProtectionSnapshot {
  state: ComputeProtectionState;
  evaluatedAt: string;
  autonomousMode: boolean;
  productionCpuPct: number | null;
  sharedCpuMillicores: number;
  currentSharedCpuBudgetMillicores: number;
  productionMemoryAvailableBytes: number | null;
  sharedMemoryCurrentBytes: number;
  currentSharedMemoryBudgetBytes: number;
  cpuPressureAvg10: number | null;
  memoryPressureAvg10: number | null;
  ioPressureAvg10: number | null;
  criticalServicesHealthy: boolean;
  unhealthyServices: string[];
  activeDiagnosticCount: number;
  throttleActive: boolean;
  emergencyStopActive: boolean;
  recoveringUntil: string | null;
  oomEventsObserved: number;
  lastAppliedEnforcement: ComputeAppliedEnforcementStatus | null;
  recentEvents: Array<{
    id: string;
    kind: string;
    previousState: ComputeProtectionState | null;
    nextState: ComputeProtectionState | null;
    detail: string;
    metrics: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

@Injectable()
export class ComputePolicyService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ServixCompute');
  private timer?: NodeJS.Timeout;
  private snapshotSequence = 0;
  private syncing = false;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === 'test') return;
    void this.startupReconcile().catch((e) => this.log.warn(`Startup compute reconciliation skipped: ${String(e)}`));
    this.timer = setInterval(() => void this.periodicTick().catch(() => undefined), 15_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async ensureLocalPolicy(orgId: string): Promise<ComputeContributionPolicy> {
    const existing = await this.prisma.computeContributionPolicy.findUnique({ where: { organizationId: orgId } });
    if (existing) return existing;

    const identity = await this.identityService.ensureIdentity(orgId);
    const created = await this.prisma.computeContributionPolicy.upsert({
      where: { organizationId: orgId },
      update: {},
      create: {
        organizationId: orgId,
        installationId: identity.installationId,
        enabled: false,
        mode: 'disabled',
        approvedStoragePaths: ['/var/lib/servix/compute'],
      },
    });
    return created;
  }

  async startupReconcile(): Promise<void> {
    const identity = await this.identityService.getHostIdentity();
    if (!identity) return;
    const policy = await this.ensureLocalPolicy(identity.organizationId);

    await this.reconcileReservations(identity.organizationId, true);
    await this.syncPolicyToHostAgent(policy);
    await this.refreshLocalSnapshot(identity.organizationId);
  }

  async periodicTick(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const identity = await this.identityService.getHostIdentity();
      if (!identity) return;

      await this.reconcileReservations(identity.organizationId, false);
      await this.refreshLocalSnapshot(identity.organizationId);
    } finally {
      this.syncing = false;
    }
  }

  private async reconcileReservations(orgId: string, startup: boolean): Promise<void> {
    const now = new Date();
    const candidates = await this.prisma.computeReservation.findMany({
      where: {
        organizationId: orgId,
        OR: [
          { state: 'reconciling' },
          { state: { in: ['requested', 'accepted', 'active'] }, expiresAt: { lte: now } },
          ...(startup ? [{ allocation: { is: { workloadCategory: 'diagnostic', state: { in: activeAllocationStates } } } }] : []),
        ],
      },
      select: { id: true },
    });
    const claims = [];
    for (const { id } of candidates) {
      const allocation = await this.prisma.$transaction(async (tx) => {
        const row = await lockReservation(tx, id, orgId);
        if (!row) return null;
        // The workload and service supervisors reattach to live leases after an API restart.
        const stale = startup && row.allocation?.workloadCategory === 'diagnostic' && activeAllocationStates.includes(row.allocation.state);
        const expired = ['requested', 'accepted', 'active'].includes(row.state) && row.expiresAt <= now;
        if (!stale && !expired && row.state !== 'reconciling') return null;
        if (!needsCleanup(row.allocation)) {
          await tx.computeReservation.update({ where: { id }, data: { state: 'expired', releasedAt: now } });
          return null;
        }
        if (row.state !== 'reconciling') {
          await tx.computeReservation.update({ where: { id }, data: {
            state: 'reconciling', revokedReason: stale ? 'API startup reconciliation' : 'Lease expired with active allocation',
          } });
        }
        await tx.computeAllocation.update({ where: { id: row.allocation.id }, data: { state: 'reconciling' } });
        return row.allocation;
      });
      if (allocation) claims.push(allocation);
    }

    let report: z.infer<typeof reconciliationReport> | undefined;
    let failure = 'Host reconciliation unavailable';
    try {
      const allocationIds = claims.map(a => a.id);
      report = reconciliationReport.parse(await this.hostAgent.post('/v1/compute/reconcile', { allocationIds }));
    } catch (error) {
      failure += `: ${String(error).slice(0, 1000)}`;
    }
    for (const allocation of claims) {
      let outcome: CleanupOutcome = { status: 'failed', detail: failure };
      if (report) {
        const failed = report.failedCleanups.find((item) => item.allocationId === allocation.id);
        if (failed) {
          outcome = { status: 'partial', detail: failed.error ?? `Host cleanup incomplete (${failed.remainingPids} PIDs)` };
        } else if (report.activeAllocationIds.includes(allocation.id) || report.managedCgroupAllocationIds.includes(allocation.id)) {
          outcome = await terminateAllocation(this.hostAgent, allocation);
        } else {
          outcome = { status: 'verified', detail: 'Host inventory confirms allocation is absent and has no failed cleanup' };
        }
      }
      const result = await finishCleanup(this.prisma, orgId, allocation.reservationId, allocation.id, outcome);
      if (result.released && result.row) this.bus.emit('compute.reservation_released', {
        orgId, actor: currentActor(), reservationId: result.row.id, destinationInstallationId: result.row.destinationInstallationId,
      });
    }
  }

  async syncPolicyToHostAgent(policy: ComputeContributionPolicy): Promise<ComputeAppliedEnforcementStatus> {
    try {
      const status = await this.hostAgent.post<ComputeAppliedEnforcementStatus>('/v1/compute/policy/sync', {
        installationId: policy.installationId,
        enabled: policy.enabled,
        emergencyStopActive: policy.emergencyStopActive,
        emergencyStopReason: policy.emergencyStopReason,
        protectionMode: policy.protectionMode,
        maxCpuMillicores: policy.maxCpuMillicores,
        maxMemoryBytes: Number(policy.maxMemoryBytes),
        maxStorageBytes: Number(policy.maxStorageBytes),
        maxDiskReadBps: policy.maxDiskReadBps == null ? null : Number(policy.maxDiskReadBps),
        maxDiskWriteBps: policy.maxDiskWriteBps == null ? null : Number(policy.maxDiskWriteBps),
        maxPids: policy.maxPids,
        minCpuHeadroomPct: policy.minCpuHeadroomPct,
        minAvailableMemoryBytes: Number(policy.minAvailableMemoryBytes),
        cpuPressureThresholdPct: policy.cpuPressureThresholdPct,
        memoryPressureThresholdPct: policy.memoryPressureThresholdPct,
        ioPressureThresholdPct: policy.ioPressureThresholdPct,
        recoveryStabilizationSec: policy.recoveryStabilizationSec,
        criticalServices: policy.criticalServices,
        approvedStoragePaths: policy.approvedStoragePaths,
        allowImagePull: policy.allowImagePull,
        approvedRegistries: policy.approvedRegistries,
        approvedImagePatterns: policy.approvedImagePatterns,
        maxImageCacheBytes: Number(policy.maxImageCacheBytes),
        maxConcurrentImagePulls: policy.maxConcurrentImagePulls,
        maxArtifactCacheBytes: Number(policy.maxArtifactCacheBytes),
        maxPeerTransferBps: policy.maxPeerTransferBps == null ? null : Number(policy.maxPeerTransferBps),
        policyRevision: policy.policyRevision,
      });

      await this.prisma.computeContributionPolicy.update({
        where: { id: policy.id },
        data: {
          lastAppliedRevision: status.appliedRevision,
          appliedEnforcementState: JSON.parse(JSON.stringify(status)),
        },
      });
      return status;
    } catch (err) {
      const failed: ComputeAppliedEnforcementStatus = {
        ...EMPTY_ENFORCEMENT_STATUS,
        appliedRevision: policy.policyRevision,
        appliedAt: new Date().toISOString(),
        verified: false,
        error: err instanceof Error ? err.message : 'Host agent unreachable',
      };
      await this.prisma.computeContributionPolicy.update({
        where: { id: policy.id },
        data: { appliedEnforcementState: JSON.parse(JSON.stringify(failed)) },
      }).catch(() => undefined);
      return failed;
    }
  }

  async getCommittedResources(orgId: string, destinationInstallationId: string): Promise<CommittedResources> {
    const now = new Date();
    const rows = await this.prisma.computeReservation.findMany({
      where: {
        organizationId: orgId,
        destinationInstallationId,
        state: { in: ['accepted', 'active', 'reconciling'] },
      },
      select: {
        state: true,
        cpuMillicores: true,
        memoryBytes: true,
        storageBytes: true,
        allocatedGpuIndices: true,
        expiresAt: true,
      },
    });

    let committedCpuMillicores = 0;
    let pendingCpuMillicores = 0;
    let committedMemoryBytes = 0;
    let pendingMemoryBytes = 0;
    let committedStorageBytes = 0;
    let pendingStorageBytes = 0;
    let activeWorkloadsCount = 0;
    const allocatedGpuIndices = new Set<number>();

    for (const r of rows) {
      if (r.state === 'accepted' && r.expiresAt <= now) continue;
      for (const gIdx of r.allocatedGpuIndices ?? []) allocatedGpuIndices.add(gIdx);
      activeWorkloadsCount++;
      if (r.state === 'active' || r.state === 'reconciling') {
        committedCpuMillicores += r.cpuMillicores;
        committedMemoryBytes += Number(r.memoryBytes);
        committedStorageBytes += Number(r.storageBytes);
      } else {
        pendingCpuMillicores += r.cpuMillicores;
        pendingMemoryBytes += Number(r.memoryBytes);
        pendingStorageBytes += Number(r.storageBytes);
      }
    }

    return {
      committedCpuMillicores,
      pendingCpuMillicores,
      committedMemoryBytes,
      pendingMemoryBytes,
      committedStorageBytes,
      pendingStorageBytes,
      activeWorkloadsCount,
      allocatedGpuIndices: [...allocatedGpuIndices],
    };
  }

  async getLocalHostProtection(): Promise<{ reachable: boolean; snapshot: HostProtectionSnapshot | null }> {
    try {
      const snapshot = await this.hostAgent.get<HostProtectionSnapshot>('/v1/compute/protection');
      return { reachable: true, snapshot };
    } catch {
      return { reachable: false, snapshot: null };
    }
  }

  async fetchLocalInventory(approvedPaths: string[]): Promise<ComputeNodeHardwareInventory | null> {
    try {
      const qs = approvedPaths.length ? `?approvedStoragePaths=${encodeURIComponent(approvedPaths.join(','))}` : '';
      return await this.hostAgent.get<ComputeNodeHardwareInventory>(`/v1/compute/inventory${qs}`);
    } catch {
      return null;
    }
  }

  async refreshLocalSnapshot(orgId: string): Promise<ComputeCapacityAdvertisement> {
    const identity = await this.identityService.ensureIdentity(orgId);
    const policyRow = await this.ensureLocalPolicy(orgId);
    const policy = mapPolicy(policyRow);

    const [liveInv, prot, committed, schedCfg] = await Promise.all([
      this.fetchLocalInventory(policy.approvedStoragePaths),
      this.getLocalHostProtection(),
      this.getCommittedResources(orgId, identity.installationId),
      this.prisma.computeSchedulerConfig.findUnique({ where: { organizationId: orgId }, select: { resourceSharingEnabled: true } }),
    ]);

    const cachedInvRow = liveInv
      ? null
      : await this.prisma.computeNodeInventory.findUnique({
          where: { organizationId_installationId: { organizationId: orgId, installationId: identity.installationId } },
        });
    const inventory = liveInv ?? (cachedInvRow?.inventory as unknown as ComputeNodeHardwareInventory | null) ?? null;

    if (liveInv) {
      await this.prisma.computeNodeInventory.upsert({
        where: { organizationId_installationId: { organizationId: orgId, installationId: identity.installationId } },
        update: {
          isLocal: true,
          serverName: identity.displayName,
          osName: liveInv.osName,
          kernelVersion: liveInv.kernelVersion,
          arch: liveInv.arch,
          servixVersion: liveInv.servixVersion,
          computeProtocolVersion: liveInv.computeProtocolVersion,
          inventory: JSON.parse(JSON.stringify(liveInv)),
          capabilities: JSON.parse(JSON.stringify(liveInv.capabilities)),
          telemetryComplete: liveInv.telemetryComplete,
          collectedAt: new Date(liveInv.collectedAt),
        },
        create: {
          organizationId: orgId,
          installationId: identity.installationId,
          isLocal: true,
          serverName: identity.displayName,
          osName: liveInv.osName,
          kernelVersion: liveInv.kernelVersion,
          arch: liveInv.arch,
          servixVersion: liveInv.servixVersion,
          computeProtocolVersion: liveInv.computeProtocolVersion,
          inventory: JSON.parse(JSON.stringify(liveInv)),
          capabilities: JSON.parse(JSON.stringify(liveInv.capabilities)),
          telemetryComplete: liveInv.telemetryComplete,
          collectedAt: new Date(liveInv.collectedAt),
        },
      });
    }

    const masterSharingOn = Boolean(schedCfg?.resourceSharingEnabled);
    const effectiveContributionEnabled = policy.enabled && masterSharingOn;

    const protectionState: ComputeProtectionState = policy.emergencyStopActive
      ? 'emergency_stop'
      : !effectiveContributionEnabled
        ? 'disabled'
        : prot.snapshot?.state ?? 'normal';

    const capacity = calculateCapacityBreakdown({
      policy: {
        enabled: effectiveContributionEnabled,
        mode: effectiveContributionEnabled ? policy.mode : 'disabled',
        maxCpuMillicores: policy.maxCpuMillicores,
        maxMemoryBytes: policy.maxMemoryBytes,
        maxStorageBytes: policy.maxStorageBytes,
        minCpuHeadroomPct: policy.minCpuHeadroomPct,
        minAvailableMemoryBytes: policy.minAvailableMemoryBytes,
        minFreeStorageBytes: policy.minFreeStorageBytes,
        maxConcurrentWorkloads: policy.maxConcurrentWorkloads,
        approvedGpuIds: policy.approvedGpuIds,
        gpuEnabled: policy.gpuEnabled,
        maxGpuMemoryBytes: policy.maxGpuMemoryBytes,
        scheduleTimezone: policy.scheduleTimezone,
        scheduleWindows: policy.scheduleWindows,
        emergencyStopActive: policy.emergencyStopActive,
        policyRevision: policy.policyRevision,
        lastAppliedRevision: policy.lastAppliedRevision,
        enforcementVerified: policy.enforcementStatus.verified,
      },
      inventory,
      committed,
      protectionState,
      criticalServicesHealthy: prot.snapshot?.criticalServicesHealthy ?? true,
    });

    this.snapshotSequence += 1;
    const now = new Date();
    const ttlSec = 60;
    const supportedRuntimes = policy.allowedRuntimes.filter((r) => {
      if (!inventory) return false;
      if (r === 'restricted_host') return inventory.capabilities.restrictedHostSupported;
      if (r === 'docker') return inventory.capabilities.dockerIsolationSupported;
      if (r === 'kvm_libvirt') return inventory.capabilities.kvmAvailable && inventory.capabilities.libvirtAvailable;
      return false;
    });
    const capabilitiesWithDriverCheck = inventory?.capabilities
      ? {
          ...inventory.capabilities,
          unsupportedReasons: inventory.capabilities.unsupportedReasons.filter(Boolean),
        }
      : emptyCapabilitiesFallback();

    await this.prisma.computeCapacitySnapshot.upsert({
      where: { organizationId_installationId: { organizationId: orgId, installationId: identity.installationId } },
      update: {
        isLocal: true,
        snapshotSequence: this.snapshotSequence,
        snapshotTimestamp: now,
        ttlSec,
        expiresAt: new Date(now.getTime() + ttlSec * 1000),
        policyRevision: policy.policyRevision,
        contributionEnabled: effectiveContributionEnabled,
        contributionMode: effectiveContributionEnabled ? policy.mode : 'disabled',
        protectionState,
        capacity: JSON.parse(JSON.stringify(capacity)),
        supportedRuntimes,
        reasonCodes: capacity.reasonCodes,
      },
      create: {
        organizationId: orgId,
        installationId: identity.installationId,
        isLocal: true,
        snapshotSequence: this.snapshotSequence,
        snapshotTimestamp: now,
        ttlSec,
        expiresAt: new Date(now.getTime() + ttlSec * 1000),
        policyRevision: policy.policyRevision,
        contributionEnabled: effectiveContributionEnabled,
        contributionMode: effectiveContributionEnabled ? policy.mode : 'disabled',
        protectionState,
        capacity: JSON.parse(JSON.stringify(capacity)),
        supportedRuntimes,
        reasonCodes: capacity.reasonCodes,
      },
    });

    return {
      installationId: identity.installationId,
      serverName: identity.displayName,
      roleLabel: identity.roleLabel as ComputeCapacityAdvertisement['roleLabel'],
      customRoleLabel: identity.customRoleLabel,
      computeProtocolVersion: '2.0',
      snapshotSequence: this.snapshotSequence,
      snapshotTimestamp: now.toISOString(),
      ttlSec,
      policyRevision: policy.policyRevision,
      contributionEnabled: effectiveContributionEnabled,
      contributionMode: effectiveContributionEnabled ? policy.mode : 'disabled',
      protectionState,
      inventory: inventory ?? emptyInventoryFallback(),
      capacity,
      supportedRuntimes,
      enforcementCapabilities: capabilitiesWithDriverCheck,
      reasonCodes: capacity.reasonCodes,
    };
  }
}

function emptyInventoryFallback(osName = 'Linux'): ComputeNodeHardwareInventory {
  return {
    collectedAt: new Date(0).toISOString(),
    staleAfterSec: 30,
    osName,
    kernelVersion: 'unknown',
    arch: process.arch,
    servixVersion: '0.0.0',
    computeProtocolVersion: '1.0',
    cpu: {
      manufacturer: null,
      model: 'Unavailable',
      arch: process.arch,
      physicalCores: 0,
      logicalProcessors: 0,
      effectiveMillicores: 0,
      existingQuotaMillicores: null,
      existingAffinityCpus: null,
      utilizationPct: null,
      sharedUsageMillicores: 0,
      nonSharedDemandMillicores: null,
      loadAverage: null,
      temperatureC: null,
      frequencyMhz: null,
      psiSomeAvg10: null,
      psiFullAvg10: null,
    },
    memory: {
      totalBytes: 0,
      availableBytes: 0,
      usedBytes: 0,
      existingLimitBytes: null,
      swapTotalBytes: 0,
      swapUsedBytes: 0,
      sharedUsageBytes: 0,
      psiSomeAvg10: null,
      psiFullAvg10: null,
      reclaimEventsCount: null,
    },
    storagePools: [],
    gpus: [],
    io: {
      psiSomeAvg10: null,
      psiFullAvg10: null,
      readBps: null,
      writeBps: null,
      busyPct: null,
      awaitMs: null,
    },
    network: {
      iface: null,
      linkSpeedMbps: null,
      rxBps: null,
      txBps: null,
      utilizationPct: null,
      bandwidthEnforcementSupported: false,
    },
    capabilities: emptyCapabilitiesFallback(),
    telemetryComplete: false,
    missingMetrics: ['host_agent_unreachable'],
  };
}

function emptyCapabilitiesFallback() {
  return {
    cgroupsVersion: 'none' as const,
    systemdAvailable: false,
    systemdVersion: null,
    cgroupHierarchy: 'unsupported' as const,
    sliceName: null,
    delegatedControllers: [],
    cpuQuotaSupported: false,
    cpuWeightSupported: false,
    cpusetSupported: false,
    memoryMaxSupported: false,
    memoryHighSupported: false,
    memorySwapMaxSupported: false,
    ioMaxSupported: false,
    pidsMaxSupported: false,
    psiSupported: false,
    storageQuotaSupported: false,
    networkBandwidthSupported: false,
    restrictedHostSupported: false,
    dockerAvailable: false,
    dockerCgroupDriver: null,
    dockerIsolationSupported: false,
    kvmAvailable: false,
    libvirtAvailable: false,
    incusAvailable: false,
    unsupportedReasons: ['host_agent_unreachable'],
  };
}
