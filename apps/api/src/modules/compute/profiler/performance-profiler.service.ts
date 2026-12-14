import { Injectable, Logger } from '@nestjs/common';
import type {
  ComputeNetworkConfidence,
  ComputeStragglerAlertView,
  ComputeWorkloadProfileView,
} from '@servix/types';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

const MAX_SAMPLES_PER_ORG = 500;

@Injectable()
export class ComputePerformanceProfilerService {
  private readonly log = new Logger('ServixComputeProfiler');
  private readonly recentStragglers = new Map<string, ComputeStragglerAlertView[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async recordSample(input: {
    orgId: string;
    planId?: string | null;
    workloadId?: string | null;
    installationId: string;
    adapterId: string;
    operation: string;
    imageDigest: string;
    arch: string;
    inputBytes: number;
    partitionItems: number;
    cpuMillicores: number;
    memoryBytes: number;
    queueDelayMs?: number;
    prepDurationMs?: number;
    executionMs: number;
    transferMs?: number;
    aggregationMs?: number;
    actualTransferredBytes?: number;
    sampleOrigin?: 'actual_isolated' | 'legacy_reference';
    failed?: boolean;
    preempted?: boolean;
  }): Promise<void> {
    if (input.sampleOrigin === 'legacy_reference') {
      // Never pollute predictive performance profiles with in-process reference evaluations.
      return;
    }
    const execMs = Math.max(1, Math.round(input.executionMs));
    const transferMs = Math.max(0, Math.round(input.transferMs ?? 0));
    const prepMs = Math.max(0, Math.round(input.prepDurationMs ?? 0));
    const aggMs = Math.max(0, Math.round(input.aggregationMs ?? 0));

    await this.prisma.computePerformanceSample.create({
      data: {
        organizationId: input.orgId,
        planId: input.planId ?? null,
        workloadId: input.workloadId ?? null,
        installationId: input.installationId,
        adapterId: input.adapterId,
        operation: input.operation,
        imageDigest: input.imageDigest,
        arch: input.arch,
        inputBytes: BigInt(Math.max(0, Math.round(input.inputBytes))),
        partitionItems: Math.max(1, Math.round(input.partitionItems)),
        cpuMillicores: input.cpuMillicores,
        memoryBytes: BigInt(input.memoryBytes),
        queueDelayMs: Math.max(0, Math.round(input.queueDelayMs ?? 0)),
        prepDurationMs: prepMs,
        executionMs: execMs,
        transferMs,
        aggregationMs: aggMs,
        actualTransferredBytes: BigInt(Math.max(0, Math.round(input.actualTransferredBytes ?? 0))),
        sampleOrigin: input.sampleOrigin ?? 'actual_isolated',
        invalidated: false,
        failed: Boolean(input.failed),
        preempted: Boolean(input.preempted),
      },
    });

    // Enforce bounded sample retention per org
    const excess = await this.prisma.computePerformanceSample.findMany({
      where: { organizationId: input.orgId },
      select: { id: true },
      orderBy: { createdAt: 'desc' },
      skip: MAX_SAMPLES_PER_ORG,
      take: 50,
    });
    if (excess.length > 0) {
      await this.prisma.computePerformanceSample.deleteMany({
        where: { id: { in: excess.map((e) => e.id) } },
      });
    }

    const recentForKey = await this.prisma.computePerformanceSample.findMany({
      where: {
        organizationId: input.orgId,
        adapterId: input.adapterId,
        operation: input.operation,
        imageDigest: input.imageDigest,
        arch: input.arch,
        failed: false,
        invalidated: false,
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    const durs = recentForKey.map((r) => r.executionMs).sort((a, b) => a - b);
    const n = durs.length;
    const avgExecutionMs = n > 0 ? Math.round((durs.reduce((s, v) => s + v, 0) / n) * 10) / 10 : execMs;
    const p95ExecutionMs = n > 0 ? durs[Math.min(n - 1, Math.floor(n * 0.95))]! : execMs;
    const avgTransferMs =
      n > 0 ? Math.round((recentForKey.reduce((s, r) => s + r.transferMs, 0) / n) * 10) / 10 : transferMs;
    const avgPrepMs =
      n > 0 ? Math.round((recentForKey.reduce((s, r) => s + r.prepDurationMs, 0) / n) * 10) / 10 : prepMs;
    const avgAggregationMs =
      n > 0 ? Math.round((recentForKey.reduce((s, r) => s + r.aggregationMs, 0) / n) * 10) / 10 : aggMs;
    const totalItems = recentForKey.reduce((s, r) => s + r.partitionItems, 0);
    const totalExecSec = Math.max(0.001, recentForKey.reduce((s, r) => s + r.executionMs, 0) / 1000);
    const avgThroughputItemsPerSec =
      n > 0 ? Math.round((totalItems / totalExecSec) * 100) / 100 : null;
    const confidence: ComputeNetworkConfidence =
      n >= 5 ? 'measured' : n >= 2 ? 'historical' : n === 1 ? 'estimated' : 'unknown';

    await this.prisma.computeWorkloadProfile.upsert({
      where: {
        organizationId_adapterId_operation_imageDigest_arch: {
          organizationId: input.orgId,
          adapterId: input.adapterId,
          operation: input.operation,
          imageDigest: input.imageDigest,
          arch: input.arch,
        },
      },
      create: {
        organizationId: input.orgId,
        adapterId: input.adapterId,
        operation: input.operation,
        imageDigest: input.imageDigest,
        arch: input.arch,
        sampleCount: n,
        avgExecutionMs,
        p95ExecutionMs,
        avgTransferMs,
        avgPrepMs,
        avgAggregationMs,
        avgThroughputItemsPerSec,
        failureCount: input.failed ? 1 : 0,
        preemptionCount: input.preempted ? 1 : 0,
        predictionConfidence: confidence,
      },
      update: {
        sampleCount: { increment: input.failed ? 0 : 1 },
        avgExecutionMs,
        p95ExecutionMs,
        avgTransferMs,
        avgPrepMs,
        avgAggregationMs,
        avgThroughputItemsPerSec,
        ...(input.failed ? { failureCount: { increment: 1 } } : {}),
        ...(input.preempted ? { preemptionCount: { increment: 1 } } : {}),
        predictionConfidence: confidence,
      },
    });
  }

  async lookupHistoricalEstimate(opts: {
    orgId: string;
    adapterId: string;
    operation: string;
    arch?: string | null;
  }): Promise<{
    avgExecutionMs: number | null;
    avgThroughputItemsPerSec: number | null;
    avgPrepMs: number | null;
    confidence: ComputeNetworkConfidence;
  }> {
    const profile = await this.prisma.computeWorkloadProfile.findFirst({
      where: {
        organizationId: opts.orgId,
        adapterId: opts.adapterId,
        operation: opts.operation,
        ...(opts.arch ? { arch: opts.arch } : {}),
      },
      orderBy: { sampleCount: 'desc' },
    });
    if (!profile) {
      return { avgExecutionMs: null, avgThroughputItemsPerSec: null, avgPrepMs: null, confidence: 'unknown' };
    }
    return {
      avgExecutionMs: profile.avgExecutionMs,
      avgThroughputItemsPerSec: profile.avgThroughputItemsPerSec,
      avgPrepMs: profile.avgPrepMs,
      confidence: (profile.predictionConfidence as ComputeNetworkConfidence) ?? 'unknown',
    };
  }

  async listProfiles(orgId: string): Promise<ComputeWorkloadProfileView[]> {
    const rows = await this.prisma.computeWorkloadProfile.findMany({
      where: { organizationId: orgId },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    return rows.map((r) => ({
      id: r.id,
      adapterId: r.adapterId,
      operation: r.operation,
      imageDigest: r.imageDigest,
      arch: r.arch,
      sampleCount: r.sampleCount,
      avgExecutionMs: r.avgExecutionMs,
      p95ExecutionMs: r.p95ExecutionMs,
      avgTransferMs: r.avgTransferMs,
      avgPrepMs: r.avgPrepMs,
      avgAggregationMs: r.avgAggregationMs,
      avgThroughputItemsPerSec: r.avgThroughputItemsPerSec,
      failureCount: r.failureCount,
      preemptionCount: r.preemptionCount,
      predictionConfidence: (r.predictionConfidence as ComputeNetworkConfidence) ?? 'unknown',
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  /**
   * Detect active partition tasks running significantly slower than expected against historical or
   * adapter baselines. Never triggers speculative duplicate execution unless explicitly enabled AND
   * the workload declares idempotency + duplicateExecutionTolerant + safe side effects.
   */
  async detectStragglers(orgId: string, opts?: { planId?: string }): Promise<ComputeStragglerAlertView[]> {
    const cfg = await this.prisma.computeSchedulerConfig.findUnique({
      where: { organizationId: orgId },
    });
    const ratioLimit = cfg?.stragglerSlowdownRatio ?? 2.5;
    const runningParts = await this.prisma.computeWorkloadPartition.findMany({
      where: {
        organizationId: orgId,
        ...(opts?.planId ? { planId: opts.planId } : {}),
        state: { in: ['running', 'preparing', 'transferring'] },
        childWorkloadId: { not: null },
      },
      take: 50,
    });
    if (!runningParts.length) return this.recentStragglers.get(orgId) ?? [];

    const childIds = runningParts.map((p) => p.childWorkloadId!).filter(Boolean);
    const workloads = await this.prisma.computeWorkload.findMany({
      where: { id: { in: childIds } },
    });
    const wlMap = new Map(workloads.map((w) => [w.id, w]));
    const peers = await this.prisma.computeNodeInventory.findMany({
      where: { organizationId: orgId },
      select: { installationId: true, serverName: true },
    });
    const nameMap = new Map(peers.map((p) => [p.installationId, p.serverName]));

    const nowMs = Date.now();
    const detected: ComputeStragglerAlertView[] = [];
    for (const part of runningParts) {
      const wl = part.childWorkloadId ? wlMap.get(part.childWorkloadId) : undefined;
      if (!wl || !wl.startedAt) continue;
      const expectedMs = Math.max(500, part.estimatedDurationMs);
      const elapsedMs = Math.max(0, nowMs - wl.startedAt.getTime());
      const slowdownRatio = Math.round((elapsedMs / expectedMs) * 100) / 100;
      if (slowdownRatio < ratioLimit) continue;

      const allowSpeculative =
        cfg?.speculativeExecutionEnabled === true &&
        wl.idempotent &&
        wl.duplicateExecutionTolerant &&
        (wl.sideEffects === 'none' || wl.sideEffects === 'idempotent');

      const actionTaken: ComputeStragglerAlertView['actionTaken'] = allowSpeculative
        ? 'speculative_duplicate'
        : part.assignedInstallationId !== wl.originInstallationId
          ? 'reduced_weight'
          : 'monitored';

      const alert: ComputeStragglerAlertView = {
        planId: part.planId,
        partitionId: part.partitionId,
        workloadId: wl.id,
        installationId: wl.executionInstallationId ?? part.assignedInstallationId,
        serverName: nameMap.get(wl.executionInstallationId ?? part.assignedInstallationId) ?? null,
        elapsedMs,
        expectedMs,
        slowdownRatio,
        actionTaken,
        detectedAt: new Date(nowMs).toISOString(),
      };
      detected.push(alert);

      if (actionTaken === 'reduced_weight') {
        this.log.warn(
          `Straggler detected: plan=${part.planId} partition=${part.partitionId} node=${alert.installationId} (${slowdownRatio}x expected)`,
        );
      }
      this.bus.emit('compute.straggler_detected', {
        orgId,
        actor: currentActor(),
        planId: part.planId,
        partitionId: part.partitionId,
        installationId: alert.installationId,
        ratio: slowdownRatio,
      });
    }

    if (detected.length > 0) {
      const merged = [...detected, ...(this.recentStragglers.get(orgId) ?? [])].slice(0, 30);
      this.recentStragglers.set(orgId, merged);
    }
    return this.recentStragglers.get(orgId) ?? [];
  }

  getRecentStragglers(orgId: string): ComputeStragglerAlertView[] {
    return this.recentStragglers.get(orgId) ?? [];
  }
}
