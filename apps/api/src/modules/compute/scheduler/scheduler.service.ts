import { Injectable } from '@nestjs/common';
import type { ComputeSchedulerConfig } from '@servix/database';
import type {
  ComputeNodeSummary,
  ComputeOverloadState,
  ComputeOverloadStatusView,
  ComputeSchedulerConfigView,
  ComputeSchedulingMode,
  ComputeWorkloadCapability,
  ComputeWorkloadView,
} from '@servix/types';
import type { UpdateComputeSchedulerConfigInput } from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { GetComputePoolQuery } from '../capacity/queries/get-pool.query.js';
import { mapSchedulerConfig } from '../shared/compute-phase4-mapper.js';
import { ComputePolicyService } from '../shared/compute-policy.service.js';
import { evaluateOverloadState, scoreCandidateNodes } from './shared/scheduler-engine.js';

@Injectable()
export class ComputeSchedulerService {
  private readonly sustainedHits = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly policyService: ComputePolicyService,
    private readonly poolQuery: GetComputePoolQuery,
    private readonly bus: DomainEventBus,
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
        mode: 'disabled',
        consumptionEnabled: false,
        assistanceEnabled: false,
        workStealingEnabled: false,
      },
    });
  }

  async getConfig(orgId: string): Promise<ComputeSchedulerConfigView> {
    const cfg = await this.ensureConfig(orgId);
    return mapSchedulerConfig(cfg);
  }

  async updateConfig(orgId: string, input: UpdateComputeSchedulerConfigInput): Promise<ComputeSchedulerConfigView> {
    const cfg = await this.ensureConfig(orgId);
    const updated = await this.prisma.computeSchedulerConfig.update({
      where: { id: cfg.id },
      data: {
        mode: input.mode ?? cfg.mode,
        consumptionEnabled: input.consumptionEnabled ?? cfg.consumptionEnabled,
        assistanceEnabled: input.assistanceEnabled ?? cfg.assistanceEnabled,
        workStealingEnabled: input.workStealingEnabled ?? cfg.workStealingEnabled,
        allowedProviders: input.allowedProviders ?? cfg.allowedProviders,
        cpuOverloadThresholdPct: input.cpuOverloadThresholdPct ?? cfg.cpuOverloadThresholdPct,
        memoryOverloadThresholdMb: input.memoryOverloadThresholdMb ?? cfg.memoryOverloadThresholdMb,
        cpuPsiOverloadThreshold: input.cpuPsiOverloadThreshold ?? cfg.cpuPsiOverloadThreshold,
        queueBacklogThreshold: input.queueBacklogThreshold ?? cfg.queueBacklogThreshold,
        queueWaitThresholdSec: input.queueWaitThresholdSec ?? cfg.queueWaitThresholdSec,
        sustainedSampleCount: input.sustainedSampleCount ?? cfg.sustainedSampleCount,
        cooldownSec: input.cooldownSec ?? cfg.cooldownSec,
        recoveryHysteresisSec: input.recoveryHysteresisSec ?? cfg.recoveryHysteresisSec,
        maxInboundPerPeer: input.maxInboundPerPeer ?? cfg.maxInboundPerPeer,
        minEstimatedBenefitMs: input.minEstimatedBenefitMs ?? cfg.minEstimatedBenefitMs,
        configRevision: { increment: 1 },
      },
    });
    this.bus.emit('compute.scheduler_updated', {
      orgId,
      actor: currentActor(),
      installationId: updated.installationId,
      mode: updated.mode,
      consumptionEnabled: updated.consumptionEnabled,
      assistanceEnabled: updated.assistanceEnabled,
    });
    return mapSchedulerConfig(updated);
  }

  async evaluateOverload(
    orgId: string,
    opts?: { recordTransition?: boolean },
  ): Promise<ComputeOverloadStatusView> {
    const cfg = await this.ensureConfig(orgId);
    const adv = await this.policyService.refreshLocalSnapshot(orgId).catch(() => null);
    const inv = adv?.inventory ?? null;
    const now = new Date();

    const [queuedRows, runningCount, activeRemoteOutCount, activeRemoteInCount] = await Promise.all([
      this.prisma.computeWorkload.findMany({
        where: {
          organizationId: orgId,
          originInstallationId: cfg.installationId,
          state: { in: ['queued', 'scheduling'] },
        },
        select: { createdAt: true, capabilities: true, distributionStrategy: true, hopCount: true },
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
      (q) => q.hopCount === 0 && q.distributionStrategy !== 'local_only' && q.capabilities.includes('remotely_executable'),
    ).length;

    const evalRes = evaluateOverloadState({
      telemetry: {
        cpuUtilizationPct: inv?.cpu.utilizationPct ?? null,
        cpuPressureAvg10: inv?.cpu.psiSomeAvg10 ?? null,
        availableMemoryBytes: inv?.memory.availableBytes ?? null,
        memoryPressureAvg10: inv?.memory.psiSomeAvg10 ?? null,
        ioPressureAvg10: null,
        queuedCount: queuedRows.length,
        runningCount,
        oldestQueueWaitSec: oldestWait,
        activeRemoteOutCount,
        activeRemoteInCount,
      },
      config: {
        mode: cfg.mode as ComputeSchedulingMode,
        consumptionEnabled: cfg.consumptionEnabled,
        assistanceEnabled: cfg.assistanceEnabled,
        cpuOverloadThresholdPct: cfg.cpuOverloadThresholdPct,
        memoryOverloadThresholdMb: cfg.memoryOverloadThresholdMb,
        cpuPsiOverloadThreshold: cfg.cpuPsiOverloadThreshold,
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
      state: evalRes.nextState,
      mode: cfg.mode as ComputeSchedulingMode,
      consumptionEnabled: cfg.consumptionEnabled,
      assistanceEnabled: cfg.assistanceEnabled,
      workStealingEnabled: cfg.workStealingEnabled,
      cpuUtilizationPct: inv?.cpu.utilizationPct ?? null,
      cpuPressureAvg10: inv?.cpu.psiSomeAvg10 ?? null,
      availableMemoryBytes: inv?.memory.availableBytes ?? null,
      memoryPressureAvg10: inv?.memory.psiSomeAvg10 ?? null,
      ioPressureAvg10: null,
      queuedCount: queuedRows.length,
      runningCount,
      oldestQueueWaitSec: oldestWait,
      eligibleForOffloadCount,
      overloadReasons: evalRes.reasons,
      sustainedHits: evalRes.sustainedHits,
      requiredSamples: cfg.sustainedSampleCount,
      evaluatedAt: now.toISOString(),
    };
  }

  async selectDestination(opts: {
    orgId: string;
    workload: Pick<
      ComputeWorkloadView,
      | 'id'
      | 'cpuMillicores'
      | 'memoryBytes'
      | 'storageBytes'
      | 'runtime'
      | 'requiredArch'
      | 'maxDurationSec'
      | 'priority'
      | 'inputArtifacts'
      | 'capabilities'
      | 'distributionStrategy'
      | 'allowedDestinations'
      | 'hopCount'
    >;
    targetInstallationId?: string | null;
    trigger: 'submission' | 'overload' | 'work_steal' | 'retry' | 'manual';
    refreshPeers?: boolean;
    persistDecision?: boolean;
    inFlightByInstall?: Map<string, { count: number; cpu: number; mem: number }>;
  }): Promise<{
    selected: ComputeNodeSummary | null;
    decision: 'scheduled_remote' | 'scheduled_local' | 'deferred' | 'rejected' | 'stolen';
    reason: string;
    score: number | null;
  }> {
    const cfg = await this.ensureConfig(opts.orgId);
    const overload = await this.evaluateOverload(opts.orgId);
    const pool = await this.poolQuery.runForOrg(opts.orgId, { refreshPeers: opts.refreshPeers ?? false });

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

    const localOverloaded =
      overload.state === 'overloaded' ||
      overload.state === 'requesting_assistance' ||
      overload.queuedCount >= cfg.queueBacklogThreshold;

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

    const scored = scoreCandidateNodes(
      {
        cpuMillicores: opts.workload.cpuMillicores,
        memoryBytes: opts.workload.memoryBytes,
        storageBytes: opts.workload.storageBytes,
        runtime: opts.workload.runtime,
        requiredArch: opts.workload.requiredArch,
        maxDurationSec: opts.workload.maxDurationSec,
        priority: opts.workload.priority,
        inputBytes,
        capabilities: opts.workload.capabilities as ComputeWorkloadCapability[],
        distributionStrategy: opts.workload.distributionStrategy,
        allowedDestinations: opts.workload.allowedDestinations,
        targetInstallationId: opts.targetInstallationId ?? null,
        hopCount: opts.workload.hopCount,
      },
      adjustedNodes.map((node) => ({
        node,
        mode: cfg.mode as ComputeSchedulingMode,
        consumptionEnabled: cfg.consumptionEnabled,
        allowedProviders: cfg.allowedProviders,
        localOverloaded,
        minEstimatedBenefitMs: cfg.minEstimatedBenefitMs,
        peerFailurePenalty: penaltyByInstall.get(node.installationId) ?? 0,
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
          trigger: opts.trigger,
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
      decision,
      reason: scored.summaryReason,
      score: scored.selected?.score ?? null,
    };
  }
}
