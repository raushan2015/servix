// Author: RAUSHAN KUMAR CHAUDHARY
import { canConsumeRemote } from '../scheduler/shared/remote-consumption.js';
import { Injectable } from '@nestjs/common';
import type { ComputeSchedulerConfig } from '@servix/database';
import type {
  ComputeOverloadDimension,
  ComputeOverloadState,
  ComputeOverloadStatusView,
  ComputeSchedulerConfigView,
  ComputeSchedulingDryRunView,
  ComputeSchedulingMode,
  ComputeWorkloadCapability,
  ComputeWorkloadView,
} from '@servix/types';
import type {
  SubmitComputeWorkloadInput,
  ToggleResourceSharingInput,
  UpdateComputeSchedulerConfigInput,
} from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { ReleaseComputeReservationCommand } from '../reservations/commands/release-reservation.command.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { GetComputePoolQuery } from '../capacity/queries/get-pool.query.js';
import { mapSchedulerConfig } from '../shared/compute-phase4-mapper.js';
import { ComputePolicyService } from '../shared/compute-policy.service.js';
import { ComputeNetworkMonitorService } from './network-monitor.service.js';
import { evaluateOverloadState, scoreCandidateNodes } from './shared/scheduler-engine.js';

@Injectable()
export class ComputeSchedulerService {
  private readonly sustainedHits = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly policyService: ComputePolicyService,
    private readonly poolQuery: GetComputePoolQuery,
    private readonly networkMonitor: ComputeNetworkMonitorService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
    private readonly releaseReservation: ReleaseComputeReservationCommand,
  ) {}

  async ensureConfig(orgId: string): Promise<ComputeSchedulerConfig> {
    const existing = await this.prisma.computeSchedulerConfig.findUnique({ where: { organizationId: orgId } });
    if (existing) return existing;
    const identity = await this.identityService.ensureIdentity(orgId);
    return this.prisma.computeSchedulerConfig.upsert({
      where: { organizationId: orgId },
      update: {},
      create: {
        organizationId: orgId,
        installationId: identity.installationId,
        resourceSharingEnabled: false,
        mode: 'disabled',
        consumptionEnabled: false,
        assistanceEnabled: false,
        workStealingEnabled: false,
      },
    });
  }

  async getConfig(orgId: string): Promise<ComputeSchedulerConfigView> {
    const cfg = await this.ensureConfig(orgId);
    const [workloads, replicas] = await Promise.all([
      this.prisma.computeWorkload?.count
        ? this.prisma.computeWorkload.count({
            where: {
              organizationId: orgId,
              executionInstallationId: { not: cfg.installationId },
              originInstallationId: cfg.installationId,
              state: { in: ['reserving', 'transferring', 'preparing', 'running', 'collecting_results'] },
            },
          })
        : Promise.resolve(0),
      this.prisma.computeServiceReplica?.count
        ? this.prisma.computeServiceReplica.count({
            where: {
              organizationId: orgId,
              state: { in: ['starting', 'healthy', 'degraded', 'draining'] },
              OR: [{ isLocal: false }, { installationId: { not: cfg.installationId } }],
            },
          })
        : Promise.resolve(0),
    ]);
    return {
      ...mapSchedulerConfig(cfg, { workloads, replicas }),
      appliedSharingRevision: this.confirmedRevision(cfg),
      sharingCleanupPending: Boolean(cfg.pendingSharingAction),
    };
  }

  private drainReplica?: (orgId: string, replicaId: string, mode: 'drain' | 'reclaim') => Promise<void>;
  private applied?: { id: string; revision: number; at: number };
  private readonly sharingSyncs = new Map<string, Promise<void>>();

  private confirmedRevision(cfg: ComputeSchedulerConfig) {
    if (!this.applied || this.applied.id !== cfg.id || Date.now() - this.applied.at >= 60_000) return null;
    return this.applied.revision;
  }

  registerReplicaDrain(handler: NonNullable<ComputeSchedulerService['drainReplica']>) {
    this.drainReplica = handler;
  }

  private async syncHost(cfg: ComputeSchedulerConfig): Promise<void> {
    if (cfg.configRevision === this.confirmedRevision(cfg)) return;
    // Older agents treat reclaimActive as a global stop. Release by reservation below.
    const applied = await this.hostAgent.post<{ resourceSharingEnabled: boolean; configRevision: number }>(
      '/v1/compute/sharing/sync',
      { resourceSharingEnabled: cfg.resourceSharingEnabled, configRevision: cfg.configRevision, reclaimActive: false },
    );
    if (applied.configRevision !== cfg.configRevision || applied.resourceSharingEnabled !== cfg.resourceSharingEnabled) {
      throw problem(503, 'SHARING_SYNC_PENDING', 'Host did not confirm the requested sharing revision');
    }
    if (this.applied?.id !== cfg.id || this.applied.revision <= cfg.configRevision) {
      this.applied = { id: cfg.id, revision: cfg.configRevision, at: Date.now() };
    }
  }

  async reconcileSharing(cfg: ComputeSchedulerConfig): Promise<void> {
    const key = `${cfg.id}:${cfg.configRevision}`;
    const existing = this.sharingSyncs.get(key);
    if (existing) return existing;
    const sync = this.applySharing(cfg);
    this.sharingSyncs.set(key, sync);
    try {
      await sync;
    } finally {
      this.sharingSyncs.delete(key);
    }
  }

  private async applySharing(cfg: ComputeSchedulerConfig) {
    const mode = cfg.pendingSharingAction;
    const actions = [this.syncHost(cfg)];
    if (!cfg.resourceSharingEnabled && (mode === 'drain' || mode === 'reclaim')) {
      actions.push(this.handleSharingDisabled(cfg.organizationId, cfg.installationId, mode));
    }
    const results = await Promise.allSettled(actions);
    if (results.some((result) => result.status === 'rejected')) {
      throw problem(503, 'SHARING_SYNC_PENDING', 'Sharing configuration saved, but host synchronization or cleanup remains unconfirmed');
    }
    if (mode) {
      await this.prisma.computeSchedulerConfig.updateMany({
        where: { id: cfg.id, configRevision: cfg.configRevision, pendingSharingAction: mode },
        data: { pendingSharingAction: null },
      });
    }
  }

  private configVersion(cfg: ComputeSchedulerConfig, enabled?: boolean, action = 'drain') {
    if (cfg.pendingSharingAction && (enabled === true ||
        (enabled === false && cfg.pendingSharingAction === 'reclaim' && action !== 'reclaim'))) {
      throw problem(409, 'SHARING_SYNC_PENDING', 'Wait for the pending sharing cleanup to finish');
    }
    return { id: cfg.id, configRevision: cfg.configRevision };
  }

  private configConflict(error: unknown): never {
    if ((error as { code?: string })?.code === 'P2025') {
      throw problem(409, 'SCHEDULER_CONFIG_CHANGED', 'Scheduler settings changed concurrently. Refresh and retry');
    }
    throw error;
  }

  async toggleResourceSharing(orgId: string, input: ToggleResourceSharingInput): Promise<ComputeSchedulerConfigView> {
    const cfg = await this.ensureConfig(orgId);
    const updated = await this.prisma.computeSchedulerConfig.update({
      where: this.configVersion(cfg, input.resourceSharingEnabled, input.drainAction),
      data: {
        resourceSharingEnabled: input.resourceSharingEnabled,
        pendingSharingAction: input.resourceSharingEnabled ? null : input.drainAction,
        configRevision: { increment: 1 },
      },
    }).catch((error: unknown) => this.configConflict(error));

    await this.reconcileSharing(updated);

    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
    this.bus.emit('compute.sharing_toggled', {
      orgId,
      actor: currentActor(),
      installationId: updated.installationId,
      enabled: updated.resourceSharingEnabled,
      drainAction: input.drainAction,
    });
    return { ...mapSchedulerConfig(updated), appliedSharingRevision: this.confirmedRevision(updated), sharingCleanupPending: false };
  }

  private async handleSharingDisabled(orgId: string, installationId: string, drainAction: 'drain' | 'reclaim'): Promise<void> {
    const now = new Date();
    // Re-queue outgoing local workloads that were only scheduling (not yet running remotely)
    await this.prisma.computeWorkload.updateMany({
      where: {
        organizationId: orgId,
        originInstallationId: installationId,
        state: 'scheduling',
      },
      data: { state: 'queued', executionInstallationId: null },
    });

    // Revoke unstarted accepted peer reservations
    await this.prisma.computeReservation.updateMany({
      where: {
        organizationId: orgId,
        destinationInstallationId: installationId,
        requestingInstallationId: { not: installationId },
        state: 'accepted',
      },
      data: {
        state: 'revoked',
        revokedReason: 'Resource sharing disabled by administrator',
        releasedAt: now,
      },
    });

    const incoming = drainAction === 'reclaim'
      ? await this.prisma.computeReservation.findMany({
          where: {
            organizationId: orgId, destinationInstallationId: installationId,
            requestingInstallationId: { not: installationId },
            state: { in: ['active', 'reconciling'] },
          },
          select: { id: true },
        })
      : [];
    const outbound = await this.prisma.computeServiceReplica.findMany({
      where: {
        organizationId: orgId, isLocal: false,
        state: { in: ['starting', 'healthy', 'degraded', 'draining'] },
      },
      select: { id: true },
    });
    const actions = [
      ...incoming.map(({ id }) => async () => {
        const released = await this.releaseReservation.executeInternal(id, orgId);
        if (released.state === 'reconciling') throw new Error('Reservation is still reconciling');
      }),
      ...outbound.map(({ id }) => async () => {
        if (!this.drainReplica) throw new Error('Replica controller is unavailable');
        await this.drainReplica(orgId, id, drainAction);
      }),
    ];
    let incomplete = false;
    for (let index = 0; index < actions.length; index += 4) {
      const batch = await Promise.allSettled(actions.slice(index, index + 4).map(run => run()));
      if (batch.some(result => result.status === 'rejected')) incomplete = true;
    }
    if (incomplete) throw new Error('Sharing cleanup incomplete');
  }

  async updateConfig(orgId: string, input: UpdateComputeSchedulerConfigInput): Promise<ComputeSchedulerConfigView> {
    const cfg = await this.ensureConfig(orgId);
    const nextMode = input.mode ?? cfg.mode;
    const nextAutomatic =
      input.automaticSchedulingEnabled !== undefined
        ? input.automaticSchedulingEnabled
        : input.mode !== undefined
          ? !['disabled', 'manual'].includes(nextMode)
          : cfg.automaticSchedulingEnabled;
    const updated = await this.prisma.computeSchedulerConfig.update({
      where: this.configVersion(cfg, input.resourceSharingEnabled, input.drainAction),
      data: {
        ...(input.resourceSharingEnabled !== undefined ? {
          resourceSharingEnabled: input.resourceSharingEnabled,
          pendingSharingAction: input.resourceSharingEnabled ? null : input.drainAction ?? 'drain',
        } : {}),
        mode: nextMode,
        automaticSchedulingEnabled: nextAutomatic,
        consumptionEnabled: input.consumptionEnabled ?? cfg.consumptionEnabled,
        assistanceEnabled: input.assistanceEnabled ?? cfg.assistanceEnabled,
        workStealingEnabled: input.workStealingEnabled ?? cfg.workStealingEnabled,
        partitioningEnabled: input.partitioningEnabled ?? cfg.partitioningEnabled,
        serviceReplicationEnabled: input.serviceReplicationEnabled ?? cfg.serviceReplicationEnabled,
        serviceLoadBalancingEnabled: input.serviceLoadBalancingEnabled ?? cfg.serviceLoadBalancingEnabled,
        migrationEnabled: input.migrationEnabled ?? cfg.migrationEnabled,
        routingBackend: input.routingBackend ?? cfg.routingBackend,
        speculativeExecutionEnabled: input.speculativeExecutionEnabled ?? cfg.speculativeExecutionEnabled,
        maxPartitionsPerWorkload: input.maxPartitionsPerWorkload ?? cfg.maxPartitionsPerWorkload,
        minPartitionDurationMs: input.minPartitionDurationMs ?? cfg.minPartitionDurationMs,
        maxTransferOverheadPct: input.maxTransferOverheadPct ?? cfg.maxTransferOverheadPct,
        stragglerSlowdownRatio: input.stragglerSlowdownRatio ?? cfg.stragglerSlowdownRatio,
        allowedProviders: input.allowedProviders ?? cfg.allowedProviders,
        cpuOverloadThresholdPct: input.cpuOverloadThresholdPct ?? cfg.cpuOverloadThresholdPct,
        memoryOverloadThresholdMb: input.memoryOverloadThresholdMb ?? cfg.memoryOverloadThresholdMb,
        cpuPsiOverloadThreshold: input.cpuPsiOverloadThreshold ?? cfg.cpuPsiOverloadThreshold,
        memoryPsiOverloadThreshold: input.memoryPsiOverloadThreshold ?? cfg.memoryPsiOverloadThreshold,
        ioPsiOverloadThreshold: input.ioPsiOverloadThreshold ?? cfg.ioPsiOverloadThreshold,
        networkUtilizationThresholdPct: input.networkUtilizationThresholdPct ?? cfg.networkUtilizationThresholdPct,
        diskLatencyThresholdMs: input.diskLatencyThresholdMs ?? cfg.diskLatencyThresholdMs,
        minStorageFreePct: input.minStorageFreePct ?? cfg.minStorageFreePct,
        queueBacklogThreshold: input.queueBacklogThreshold ?? cfg.queueBacklogThreshold,
        queueWaitThresholdSec: input.queueWaitThresholdSec ?? cfg.queueWaitThresholdSec,
        sustainedSampleCount: input.sustainedSampleCount ?? cfg.sustainedSampleCount,
        cooldownSec: input.cooldownSec ?? cfg.cooldownSec,
        recoveryHysteresisSec: input.recoveryHysteresisSec ?? cfg.recoveryHysteresisSec,
        maxInboundPerPeer: input.maxInboundPerPeer ?? cfg.maxInboundPerPeer,
        minEstimatedBenefitMs: input.minEstimatedBenefitMs ?? cfg.minEstimatedBenefitMs,
        minEstimatedImprovementPct: input.minEstimatedImprovementPct ?? cfg.minEstimatedImprovementPct,
        configRevision: { increment: 1 },
      },
    }).catch((error: unknown) => this.configConflict(error));
    await this.reconcileSharing(updated);
    if (input.resourceSharingEnabled === false && cfg.resourceSharingEnabled) {
      this.bus.emit('compute.sharing_toggled', {
        orgId,
        actor: currentActor(),
        installationId: updated.installationId,
        enabled: false,
        drainAction: input.drainAction ?? 'drain',
      });
    } else if (input.resourceSharingEnabled === true && !cfg.resourceSharingEnabled) {
      this.bus.emit('compute.sharing_toggled', {
        orgId,
        actor: currentActor(),
        installationId: updated.installationId,
        enabled: true,
        drainAction: 'drain',
      });
    }
    await this.policyService.refreshLocalSnapshot(orgId).catch(() => undefined);
    this.bus.emit('compute.scheduler_updated', {
      orgId,
      actor: currentActor(),
      installationId: updated.installationId,
      mode: updated.mode,
      consumptionEnabled: updated.consumptionEnabled,
      assistanceEnabled: updated.assistanceEnabled,
    });
    return { ...mapSchedulerConfig(updated), appliedSharingRevision: this.confirmedRevision(updated), sharingCleanupPending: false };
  }

  async evaluateOverload(
    orgId: string,
    opts?: { recordTransition?: boolean },
  ): Promise<ComputeOverloadStatusView & { dimensions: ComputeOverloadDimension[] }> {
    const cfg = await this.ensureConfig(orgId);
    const [adv, prot] = await Promise.all([
      this.policyService.refreshLocalSnapshot(orgId).catch(() => null),
      this.policyService.getLocalHostProtection().catch(() => ({ reachable: false, snapshot: null })),
    ]);
    const inv = adv?.inventory ?? null;
    const now = new Date();

    const [queuedRows, runningCount, activeRemoteOutCount, activeRemoteInCount] = await Promise.all([
      this.prisma.computeWorkload.findMany({
        where: {
          organizationId: orgId,
          originInstallationId: cfg.installationId,
          state: { in: ['queued', 'scheduling'] },
        },
        select: { createdAt: true, capabilities: true, distributionStrategy: true, dataLocality: true, hopCount: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.computeWorkload.count({
        where: {
          organizationId: orgId,
          executionInstallationId: cfg.installationId,
          state: { in: ['preparing', 'running', 'collecting_results'] },
        },
      }),
      this.prisma.computeWorkload.count({
        where: {
          organizationId: orgId,
          originInstallationId: cfg.installationId,
          executionInstallationId: { not: cfg.installationId },
          state: { in: ['reserving', 'transferring', 'preparing', 'running', 'collecting_results'] },
        },
      }),
      this.prisma.computeWorkload.count({
        where: {
          organizationId: orgId,
          originInstallationId: { not: cfg.installationId },
          executionInstallationId: cfg.installationId,
          state: { in: ['preparing', 'running', 'collecting_results'] },
        },
      }),
    ]);

    const oldestWait = queuedRows[0] ? Math.max(0, Math.round((now.getTime() - queuedRows[0].createdAt.getTime()) / 1000)) : 0;
    const eligibleForOffloadCount = queuedRows.filter(
      (q) =>
        q.hopCount === 0 &&
        q.distributionStrategy !== 'local_only' &&
        q.dataLocality !== 'strict_local' &&
        q.capabilities.includes('remotely_executable'),
    ).length;

    const ioPressureAvg10 = inv?.io?.psiSomeAvg10 ?? prot.snapshot?.ioPressureAvg10 ?? null;
    const memoryPressureAvg10 = inv?.memory.psiSomeAvg10 ?? prot.snapshot?.memoryPressureAvg10 ?? null;
    const swapUsedPct =
      inv && inv.memory.swapTotalBytes > 0
        ? Math.round((inv.memory.swapUsedBytes / inv.memory.swapTotalBytes) * 1000) / 10
        : null;
    const approvedPools = inv?.storagePools.filter((p) => p.approved && p.totalBytes > 0) ?? [];
    const storageLowestFreePct =
      approvedPools.length > 0
        ? Math.min(...approvedPools.map((p) => Math.round((p.availableBytes / p.totalBytes) * 1000) / 10))
        : null;
    const diskAwaitMs = inv?.io?.awaitMs ?? null;
    const networkUtilizationPct = inv?.network.utilizationPct ?? null;
    const unhealthyServices = prot.snapshot?.unhealthyServices ?? [];

    const evalRes = evaluateOverloadState({
      telemetry: {
        cpuUtilizationPct: inv?.cpu.utilizationPct ?? null,
        cpuPressureAvg10: inv?.cpu.psiSomeAvg10 ?? prot.snapshot?.cpuPressureAvg10 ?? null,
        runnableTasks: inv?.cpu.runnableTasks ?? null,
        logicalProcessors: inv?.cpu.logicalProcessors ?? null,
        availableMemoryBytes: inv?.memory.availableBytes ?? null,
        memoryPressureAvg10,
        swapUsedPct,
        ioPressureAvg10,
        diskAwaitMs,
        storageLowestFreePct,
        networkUtilizationPct,
        unhealthyServices,
        queuedCount: queuedRows.length,
        runningCount,
        oldestQueueWaitSec: oldestWait,
        activeRemoteOutCount,
        activeRemoteInCount,
      },
      config: {
        resourceSharingEnabled: cfg.resourceSharingEnabled,
        mode: cfg.mode as ComputeSchedulingMode,
        consumptionEnabled: cfg.consumptionEnabled,
        assistanceEnabled: cfg.assistanceEnabled,
        cpuOverloadThresholdPct: cfg.cpuOverloadThresholdPct,
        memoryOverloadThresholdMb: cfg.memoryOverloadThresholdMb,
        cpuPsiOverloadThreshold: cfg.cpuPsiOverloadThreshold,
        memoryPsiOverloadThreshold: cfg.memoryPsiOverloadThreshold,
        ioPsiOverloadThreshold: cfg.ioPsiOverloadThreshold,
        networkUtilizationThresholdPct: cfg.networkUtilizationThresholdPct,
        diskLatencyThresholdMs: cfg.diskLatencyThresholdMs,
        minStorageFreePct: cfg.minStorageFreePct,
        queueBacklogThreshold: cfg.queueBacklogThreshold,
        queueWaitThresholdSec: cfg.queueWaitThresholdSec,
        sustainedSampleCount: cfg.sustainedSampleCount,
        recoveryHysteresisSec: cfg.recoveryHysteresisSec,
      },
      previousState: cfg.currentOverloadState as ComputeOverloadState,
      previousHits: this.sustainedHits.get(orgId) ?? 0,
      overloadSince: cfg.overloadSince,
      now,
    });

    this.sustainedHits.set(orgId, evalRes.sustainedHits);

    if (evalRes.nextState !== cfg.currentOverloadState || opts?.recordTransition !== false) {
      const prev = cfg.currentOverloadState;
      await this.prisma.computeSchedulerConfig.update({
        where: { id: cfg.id },
        data: {
          currentOverloadState: evalRes.nextState,
          overloadSince: evalRes.overloaded ? (cfg.overloadSince ?? now) : evalRes.nextState === 'recovering' ? cfg.overloadSince : null,
          lastEvaluatedAt: now,
        },
      });
      if (prev !== evalRes.nextState) {
        this.bus.emit('compute.overload_state_changed', {
          orgId,
          actor: currentActor(),
          installationId: cfg.installationId,
          previousState: prev,
          nextState: evalRes.nextState,
        });
      }
    }

    return {
      installationId: cfg.installationId,
      resourceSharingEnabled: cfg.resourceSharingEnabled,
      state: evalRes.nextState,
      mode: cfg.mode as ComputeSchedulingMode,
      consumptionEnabled: cfg.consumptionEnabled,
      assistanceEnabled: cfg.assistanceEnabled,
      workStealingEnabled: cfg.workStealingEnabled,
      cpuUtilizationPct: inv?.cpu.utilizationPct ?? null,
      cpuPressureAvg10: inv?.cpu.psiSomeAvg10 ?? prot.snapshot?.cpuPressureAvg10 ?? null,
      availableMemoryBytes: inv?.memory.availableBytes ?? null,
      memoryPressureAvg10,
      ioPressureAvg10,
      diskAwaitMs,
      swapUsedPct,
      storageLowestFreePct,
      networkUtilizationPct,
      unhealthyServices,
      overloadDimensions: evalRes.dimensions,
      queuedCount: queuedRows.length,
      runningCount,
      oldestQueueWaitSec: oldestWait,
      eligibleForOffloadCount,
      overloadReasons: evalRes.reasons,
      sustainedHits: evalRes.sustainedHits,
      requiredSamples: cfg.sustainedSampleCount,
      evaluatedAt: now.toISOString(),
      dimensions: evalRes.dimensions,
    };
  }

  async placementSnapshot(opts: {
    orgId: string;
    overload?: ComputeOverloadStatusView & { dimensions: ComputeOverloadDimension[] };
    refreshPeers?: boolean;
    persistDecision?: boolean;
  }) {
    const cfg = await this.ensureConfig(opts.orgId);
    const overload = opts.overload ?? await this.evaluateOverload(opts.orgId, { recordTransition: opts.persistDecision !== false });
    const pool = await this.poolQuery.runForOrg(opts.orgId, { refreshPeers: opts.refreshPeers ?? false });

    const identity = await this.identityService.ensureIdentity(opts.orgId);
    const peers = await this.prisma.connectPeer.findMany({ where: { organizationId: opts.orgId, trustStatus: 'trusted' } });
    if (opts.refreshPeers !== false) {
      await Promise.allSettled(
        peers.filter((p) => p.availabilityStatus === 'online' && canConsumeRemote(cfg, p.peerInstallationId))
          .map((p) => this.networkMonitor.maybeProbePeer(identity, p)),
      );
    }
    const netByInstall = new Map(peers.map((p) => [p.peerInstallationId, this.networkMonitor.getPeerMetrics(p)]));

    const failureRows = await this.prisma.computeExecutionAttempt.groupBy({
      by: ['executionInstallationId'],
      where: {
        organizationId: opts.orgId,
        state: { in: ['failed', 'preempted'] },
        createdAt: { gte: new Date(Date.now() - 15 * 60_000) },
      },
      _count: { _all: true },
    });
    const penaltyByInstall = new Map(failureRows.map((r) => [r.executionInstallationId, r._count._all]));

    return {
      cfg, overload, pool, netByInstall, penaltyByInstall,
      histories: new Map<string, Map<string, number[]>>(),
    };
  }

  private async executionHistory(orgId: string, spec: Pick<ComputeWorkloadView,
    'category' | 'runtime' | 'cpuMillicores' | 'memoryBytes' | 'imageDigest' | 'command' | 'arguments'>) {
    const histRows = await this.prisma.computeExecutionAttempt.findMany({
      where: {
        organizationId: orgId,
        state: 'completed',
        fenced: false,
        exitCode: 0,
        createdAt: { gte: new Date(Date.now() - 7 * 24 * 3600_000) },
        workload: {
          category: spec.category, runtime: spec.runtime, cpuMillicores: spec.cpuMillicores,
          memoryBytes: BigInt(spec.memoryBytes), imageDigest: spec.imageDigest,
          command: { equals: spec.command }, arguments: { equals: spec.arguments },
        },
        startedAt: { not: null },
        endedAt: { not: null },
      },
      select: { executionInstallationId: true, startedAt: true, endedAt: true,
        workload: { select: { prepDurationMs: true, transferDurationMs: true } } },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    const histDurs = new Map<string, number[]>();
    for (const h of histRows) {
      if (!h.startedAt || !h.endedAt) continue;
      const ms = h.endedAt.getTime() - h.startedAt.getTime() -
        (h.workload.prepDurationMs ?? 0) - (h.workload.transferDurationMs ?? 0);
      if (ms <= 0) continue;
      const arr = histDurs.get(h.executionInstallationId) ?? [];
      arr.push(ms);
      histDurs.set(h.executionInstallationId, arr);
    }
    return histDurs;
  }

  async selectDestination(opts: {
    orgId: string;
    snapshot?: Awaited<ReturnType<ComputeSchedulerService['placementSnapshot']>>;
    workload: Pick<
      ComputeWorkloadView,
      | 'id'
      | 'category'
      | 'cpuMillicores'
      | 'memoryBytes'
      | 'storageBytes'
      | 'gpuCount'
      | 'gpuMemoryBytes'
      | 'gpuVendor'
      | 'runtime'
      | 'requiredArch'
      | 'maxDurationSec'
      | 'priority'
      | 'inputArtifacts'
      | 'outputDeclarations'
      | 'capabilities'
      | 'distributionStrategy'
      | 'dataLocality'
      | 'allowedDestinations'
      | 'hopCount'
    > & Partial<Pick<ComputeWorkloadView, 'imageDigest' | 'command' | 'arguments'>>;
    targetInstallationId?: string | null;
    trigger: 'submission' | 'overload' | 'work_steal' | 'retry' | 'manual' | 'plan';
    refreshPeers?: boolean;
    persistDecision?: boolean;
    inFlightByInstall?: Map<string, { count: number; cpu: number; mem: number }>;
  }) {
    const { cfg, overload, pool, netByInstall, penaltyByInstall, histories } =
      opts.snapshot ?? await this.placementSnapshot(opts);
    const { category, runtime, cpuMillicores, memoryBytes, imageDigest, command, arguments: args } = opts.workload;
    // Dry runs without a pinned executable have no comparable history.
    const spec = imageDigest && command && args
      ? { category, runtime, cpuMillicores, memoryBytes, imageDigest, command, arguments: args } : null;
    const key = JSON.stringify(spec);
    const histDurs = histories.get(key) ?? (spec ? await this.executionHistory(opts.orgId, spec) : new Map<string, number[]>());
    histories.set(key, histDurs);
    const medianDuration = (instId: string): number | null => {
      const samples = histDurs.get(instId);
      if (!samples || samples.length < 3) return null;
      return samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)]!;
    };

    const adjustedNodes = pool.nodes.map((n) => {
      const inflight = opts.inFlightByInstall?.get(n.installationId);
      if (!inflight || !n.capacity) return n;
      const availSlots = Math.max(0, n.capacity.maxConcurrentWorkloads - n.capacity.activeWorkloadsCount - inflight.count);
      const nextCpu = Math.max(0, n.capacity.eligibleCpuMillicores - inflight.cpu);
      const nextMem = Math.max(0, n.capacity.eligibleMemoryBytes - inflight.mem);
      const nextReasons = availSlots <= 0 ? [...n.capacity.reasonCodes, 'MAX_WORKLOADS_REACHED' as const] : n.capacity.reasonCodes;
      return {
        ...n,
        capacity: {
          ...n.capacity,
          activeWorkloadsCount: n.capacity.activeWorkloadsCount + inflight.count,
          eligibleCpuMillicores: availSlots <= 0 ? 0 : nextCpu,
          eligibleMemoryBytes: availSlots <= 0 ? 0 : nextMem,
          eligible: n.capacity.eligible && availSlots > 0,
          reasonCodes: nextReasons,
        },
      };
    });

    const inputBytes = opts.workload.inputArtifacts.reduce(
      (sum, a) => sum + (a.dataBase64 ? Math.floor((a.dataBase64.length * 3) / 4) : (a.sizeBytes ?? 0)),
      0,
    );
    const expectedOutputBytes = opts.workload.outputDeclarations?.reduce((s, d) => s + (d.maxBytes ?? 8192), 0) ?? 0;

    const localOverloaded =
      overload.state === 'overloaded' ||
      overload.state === 'requesting_assistance' ||
      overload.queuedCount >= cfg.queueBacklogThreshold;

    const scored = scoreCandidateNodes(
      {
        cpuMillicores: opts.workload.cpuMillicores,
        memoryBytes: opts.workload.memoryBytes,
        storageBytes: opts.workload.storageBytes,
        gpuCount: opts.workload.gpuCount ?? 0,
        gpuMemoryBytes: opts.workload.gpuMemoryBytes ?? 0,
        gpuVendor: opts.workload.gpuVendor ?? null,
        runtime: opts.workload.runtime,
        requiredArch: opts.workload.requiredArch,
        maxDurationSec: opts.workload.maxDurationSec,
        priority: opts.workload.priority,
        inputBytes,
        expectedOutputBytes,
        capabilities: opts.workload.capabilities as ComputeWorkloadCapability[],
        distributionStrategy: opts.workload.distributionStrategy,
        dataLocality: opts.workload.dataLocality ?? 'strict_local',
        allowedDestinations: opts.workload.allowedDestinations,
        targetInstallationId: opts.targetInstallationId ?? null,
        hopCount: opts.workload.hopCount,
        overloadDimensions: overload.dimensions,
        queuedBehindCount: overload.queuedCount,
        historicalLocalDurationMs: medianDuration(cfg.installationId),
        trigger: opts.trigger,
      },
      adjustedNodes.map((node) => ({
        node,
        resourceSharingEnabled: cfg.resourceSharingEnabled,
        automaticSchedulingEnabled: cfg.automaticSchedulingEnabled,
        mode: cfg.mode as ComputeSchedulingMode,
        consumptionEnabled: cfg.consumptionEnabled,
        allowedProviders: cfg.allowedProviders,
        localOverloaded,
        minEstimatedBenefitMs: cfg.minEstimatedBenefitMs,
        minEstimatedImprovementPct: cfg.minEstimatedImprovementPct,
        peerFailurePenalty: penaltyByInstall.get(node.installationId) ?? 0,
        networkMetrics: node.isLocal ? null : (netByInstall.get(node.installationId) ?? null),
        historicalPeerDurationMs: medianDuration(node.installationId),
      })),
    );

    const selectedNode = scored.selected
      ? pool.nodes.find((n) => n.installationId === scored.selected!.installationId) ?? null
      : null;

    const decision: 'scheduled_remote' | 'scheduled_local' | 'deferred' | 'rejected' | 'stolen' = !selectedNode
      ? 'deferred'
      : selectedNode.isLocal
        ? 'scheduled_local'
        : opts.trigger === 'work_steal'
          ? 'stolen'
          : 'scheduled_remote';

    if (opts.persistDecision !== false) {
      await this.prisma.computeSchedulingDecision.create({
        data: {
          organizationId: opts.orgId,
          workloadId: opts.workload.id,
          trigger: opts.trigger === 'plan' ? 'submission' : opts.trigger,
          mode: cfg.mode,
          selectedInstallationId: selectedNode?.installationId ?? null,
          selectedPeerId: selectedNode?.peerId ?? null,
          decision,
          score: scored.selected?.score ?? null,
          reason: scored.summaryReason,
          candidates: JSON.parse(JSON.stringify(scored.all)),
        },
      });
    }

    return {
      selected: selectedNode,
      selectedScore: scored.selected,
      allCandidates: scored.all,
      decision,
      reason: scored.summaryReason,
      score: scored.selected?.score ?? null,
      resourceSharingEnabled: cfg.resourceSharingEnabled,
    };
  }

  /** Dry-run scheduling evaluation without reserving resources or dispatching execution. */
  async dryRunSchedule(orgId: string, input: SubmitComputeWorkloadInput): Promise<ComputeSchedulingDryRunView> {
    const res = await this.selectDestination({
      orgId,
      workload: {
        id: 'dry-run',
        category: input.category,
        cpuMillicores: input.cpuMillicores,
        memoryBytes: input.memoryBytes,
        storageBytes: input.storageBytes,
        runtime: input.runtime,
        requiredArch: input.requiredArch ?? null,
        maxDurationSec: input.maxDurationSec,
        priority: input.priority,
        inputArtifacts: input.inputArtifacts,
        outputDeclarations: input.outputDeclarations,
        capabilities: input.capabilities,
        distributionStrategy: input.distributionStrategy,
        dataLocality: input.dataLocality,
        allowedDestinations: input.allowedDestinations,
        hopCount: 0,
      },
      targetInstallationId: input.targetInstallationId ?? null,
      trigger: 'manual',
      refreshPeers: true,
      persistDecision: false,
    });

    const d = res.decision === 'stolen' ? 'scheduled_remote' : res.decision;
    return {
      evaluatedAt: new Date().toISOString(),
      resourceSharingEnabled: res.resourceSharingEnabled,
      wouldDistribute: d === 'scheduled_remote',
      decision: d,
      recommendedDestinationInstallationId: res.selected?.installationId ?? null,
      recommendedServerName: res.selected?.serverName ?? null,
      estimatedLocalCompletionMs: res.selectedScore?.estimatedLocalCompletionMs ?? null,
      estimatedRemoteCompletionMs: res.selectedScore?.estimatedRemoteCompletionMs ?? null,
      estimatedImprovementMs: res.selectedScore?.estimatedBenefitMs ?? null,
      estimatedImprovementPct: res.selectedScore?.estimatedImprovementPct ?? null,
      reason: res.reason,
      candidates: res.allCandidates,
    };
  }
}
