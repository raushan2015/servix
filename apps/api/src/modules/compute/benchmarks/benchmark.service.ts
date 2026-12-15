// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ComputeBenchmarkRunView } from '@servix/types';
import type { LogicalWorkloadSpecInput, RunComputeBenchmarkInput } from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { badRequest, problem } from '../../../core/errors/problem.js';
import { ComputeLogicalWorkloadService } from '../planner/logical-workload.service.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';

@Injectable()
export class ComputeBenchmarkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: ComputeSchedulerService,
    private readonly planner: ComputeLogicalWorkloadService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  private async resolveRunnerImage(): Promise<{ image: string; imageDigest: string }> {
    for (const candidate of ['servix/compute-runner:v1', 'node:24-alpine']) {
      try {
        const res = await this.hostAgent.get<{ image: string; digest: string }>(
          `/v1/compute/images/inspect?image=${encodeURIComponent(candidate)}`,
        );
        if (res?.digest?.startsWith('sha256:')) {
          return { image: res.image, imageDigest: res.digest };
        }
      } catch {
        // Try next preloaded runtime image
      }
    }
    throw problem(503, 'BENCHMARK_IMAGE_UNAVAILABLE', 'A pinned local runner image is required for isolated measurements');
  }

  async runControlledBenchmark(orgId: string, ownerUserId: string, input: RunComputeBenchmarkInput): Promise<ComputeBenchmarkRunView> {
    if (input.adapterId !== 'dataset_processing' || input.operation !== 'sum') {
      throw badRequest('UNSUPPORTED_BENCHMARK', 'Only the dataset_processing sum benchmark is implemented');
    }
    const [cfg, img] = await Promise.all([this.scheduler.ensureConfig(orgId), this.resolveRunnerImage()]);
    const items = Array.from({ length: input.itemCount }, (_, i) => ({
      id: i,
      value: (i % 97) + 1,
      group: `g${i % 4}`,
    }));
    const rawData = items.map((row) => JSON.stringify(row)).join('\n');
    const rawBytes = Buffer.byteLength(rawData, 'utf8');

    const benchmark: LogicalWorkloadSpecInput = {
      name: `bench-${input.suiteName}`,
      adapterId: 'dataset_processing',
      category: 'data_processing',
      operation: 'sum',
      input: {
        format: 'ndjson',
        field: 'value',
        schema: [
          { name: 'id', type: 'number' },
          { name: 'value', type: 'number' },
          { name: 'group', type: 'string' },
        ],
        recordCount: items.length,
        data: rawData,
      },
      capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'],
      distributionStrategy: 'parallel_batch',
      sideEffects: 'none',
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless',
      dataLocality: 'any',
      networkSensitivity: 'low',
      cpuMillicores: 500,
      memoryBytes: 64 * 1024 * 1024,
      storageBytes: 32 * 1024 * 1024,
      maxDurationSec: 60,
      executeSynchronously: true,
      waitForCompletion: true,
      verificationMode: 'distributed_isolated',
      image: img.image,
      imageDigest: img.imageDigest,
      checkpointSupport: 'none',
      preemptionBehavior: 'none',
    };
    const expected = items.reduce((sum, row) => sum + row.value, 0);
    const local = await this.planner.submitLogicalWorkload(orgId, ownerUserId, {
      ...benchmark, distributionStrategy: 'local_only', dataLocality: 'strict_local',
    });
    const localDurationMs = local.measuredLocalBaselineMs;
    if (local.state !== 'completed' || !localDurationMs || local.outputSummary?.count !== items.length ||
        local.outputSummary?.value !== expected || !local.outputChecksumSha256) {
      throw problem(502, 'BENCHMARK_BASELINE_FAILED', 'Local isolated execution did not produce the expected result');
    }
    const localDigest = local.outputChecksumSha256;

    let distributedDurationMs: number | null = null;
    let estimatedLocalBaselineMs: number | null = null;
    let totalTransferredBytes = 0;
    let partitioningOverheadMs = 0;
    let schedulingOverheadMs = 0;
    let measuredPlanId = local.id;
    let aggregationOverheadMs = 0;
    let retainedLocalReason: string | null = null;
    let outputVerified = true;

    if (input.compareMode !== 'local_only') {
      const distPlan = await this.planner.submitLogicalWorkload(orgId, ownerUserId, benchmark);
      measuredPlanId = distPlan.id;
      distributedDurationMs = distPlan.measuredDistributedMs ?? null;
      estimatedLocalBaselineMs = distPlan.estimatedLocalMs;
      totalTransferredBytes = distPlan.totalTransferredBytes;
      partitioningOverheadMs = distPlan.partitioningOverheadMs;
      schedulingOverheadMs = distPlan.schedulingOverheadMs;
      aggregationOverheadMs = distPlan.aggregationOverheadMs;
      outputVerified = distPlan.state === 'completed' && distPlan.outputSummary?.count === items.length &&
        distPlan.outputSummary?.value === expected && distPlan.outputChecksumSha256 === localDigest;
      if (distributedDurationMs == null) {
        retainedLocalReason = distPlan.reason;
      }
    }

    const speedupRatio =
      outputVerified && distributedDurationMs && distributedDurationMs > 0
        ? Math.round((localDurationMs / distributedDurationMs) * 100) / 100
        : null;

    // Sum host preparation work across completed partitions of the measured run.
    const preparation = await this.prisma.computeWorkload.aggregate({
      where: { organizationId: orgId, parentPlanId: measuredPlanId, state: 'completed' },
      _sum: { prepDurationMs: true },
    });
    const saved = await this.prisma.computeBenchmarkRun.create({
      data: {
        organizationId: orgId,
        suiteName: input.suiteName,
        adapterId: input.adapterId,
        operation: input.operation,
        itemCount: input.itemCount,
        workloadInputBytes: BigInt(rawBytes),
        resourceSharingEnabled: cfg.resourceSharingEnabled,
        networkProfile: distributedDurationMs != null ? 'live_cluster' : 'local_only',
        localDurationMs,
        distributedDurationMs,
        estimatedLocalBaselineMs,
        speedupRatio,
        totalTransferredBytes: BigInt(totalTransferredBytes),
        partitioningOverheadMs,
        schedulingOverheadMs,
        prepOverheadMs: preparation._sum.prepDurationMs ?? 0,
        aggregationOverheadMs,
        retainedLocalReason,
        outputVerified,
        details: { localDigest },
      },
    });

    this.bus.emit('compute.benchmark_completed', {
      orgId,
      actor: currentActor(),
      benchmarkId: saved.id,
      suiteName: saved.suiteName,
      speedRatio: saved.speedupRatio,
    });

    return {
      id: saved.id,
      suiteName: saved.suiteName,
      adapterId: saved.adapterId,
      operation: saved.operation,
      itemCount: saved.itemCount,
      workloadInputBytes: Number(saved.workloadInputBytes),
      resourceSharingEnabled: saved.resourceSharingEnabled,
      networkProfile: saved.networkProfile,
      localDurationMs: saved.localDurationMs,
      distributedDurationMs: saved.distributedDurationMs,
      estimatedLocalBaselineMs: saved.estimatedLocalBaselineMs,
      speedupRatio: saved.speedupRatio,
      totalTransferredBytes: Number(saved.totalTransferredBytes),
      partitioningOverheadMs: saved.partitioningOverheadMs,
      schedulingOverheadMs: saved.schedulingOverheadMs,
      prepOverheadMs: saved.prepOverheadMs,
      aggregationOverheadMs: saved.aggregationOverheadMs,
      reclamationEvents: saved.reclamationEvents,
      retainedLocalReason: saved.retainedLocalReason,
      outputVerified: saved.outputVerified,
      details: (saved.details as Record<string, unknown>) ?? {},
      createdAt: saved.createdAt.toISOString(),
    };
  }
}
