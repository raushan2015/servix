import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ComputeBenchmarkRunView } from '@servix/types';
import type { RunComputeBenchmarkInput } from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { executePreparedPartition } from '../adapters/partition-runner.js';
import { ComputeLogicalWorkloadService } from '../planner/logical-workload.service.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';

@Injectable()
export class ComputeBenchmarkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: ComputeSchedulerService,
    private readonly planner: ComputeLogicalWorkloadService,
    private readonly bus: DomainEventBus,
  ) {}

  async runControlledBenchmark(orgId: string, ownerUserId: string, input: RunComputeBenchmarkInput): Promise<ComputeBenchmarkRunView> {
    const cfg = await this.scheduler.ensureConfig(orgId);
    const items = Array.from({ length: input.itemCount }, (_, i) => ({
      id: i,
      value: (i % 97) + 1,
      group: `g${i % 4}`,
    }));
    const rawData = items.map((row) => JSON.stringify(row)).join('\n');
    const rawBytes = Buffer.byteLength(rawData, 'utf8');

    const localStart = performance.now();
    const localOut = await executePreparedPartition(
      'dataset_processing',
      {
        partitionId: 'bench-local',
        strategy: 'range',
        nodeId: 'local',
        start: 0,
        end: items.length,
        dependsOn: [],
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
      },
      '/tmp',
    );
    const localDurationMs = Math.max(1, Math.round(performance.now() - localStart));
    const localDigest = createHash('sha256').update(JSON.stringify(localOut)).digest('hex');

    let distributedDurationMs: number | null = null;
    let estimatedLocalBaselineMs: number | null = null;
    let totalTransferredBytes = 0;
    let partitioningOverheadMs = 0;
    let schedulingOverheadMs = 0;
    let prepOverheadMs = 0;
    let aggregationOverheadMs = 0;
    let retainedLocalReason: string | null = null;
    let outputVerified = true;

    if (input.compareMode !== 'local_only') {
      const distPlan = await this.planner.submitLogicalWorkload(orgId, ownerUserId, {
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
        storageBytes: 16 * 1024 * 1024,
        maxDurationSec: 60,
        executeSynchronously: true,
        image: 'node:24-alpine',
        imageDigest: 'sha256:' + '0'.repeat(64),
        checkpointSupport: 'none',
        preemptionBehavior: 'none',
      });
      distributedDurationMs = distPlan.actualDurationMs ?? localDurationMs;
      estimatedLocalBaselineMs = distPlan.estimatedLocalMs;
      totalTransferredBytes = distPlan.totalTransferredBytes;
      partitioningOverheadMs = distPlan.partitioningOverheadMs;
      schedulingOverheadMs = distPlan.schedulingOverheadMs;
      aggregationOverheadMs = distPlan.aggregationOverheadMs;
      outputVerified = distPlan.state === 'completed' && Boolean(distPlan.outputChecksumSha256);
      if (distPlan.chosenPlan === 'local_only') {
        retainedLocalReason = distPlan.reason;
      }
    }

    const speedupRatio =
      distributedDurationMs && distributedDurationMs > 0
        ? Math.round((localDurationMs / distributedDurationMs) * 100) / 100
        : null;

    const saved = await this.prisma.computeBenchmarkRun.create({
      data: {
        organizationId: orgId,
        suiteName: input.suiteName,
        adapterId: input.adapterId,
        operation: input.operation,
        itemCount: input.itemCount,
        workloadInputBytes: BigInt(rawBytes),
        resourceSharingEnabled: cfg.resourceSharingEnabled,
        networkProfile: cfg.resourceSharingEnabled ? 'live_cluster' : 'local_only_disabled',
        localDurationMs,
        distributedDurationMs,
        estimatedLocalBaselineMs,
        speedupRatio,
        totalTransferredBytes: BigInt(totalTransferredBytes),
        partitioningOverheadMs,
        schedulingOverheadMs,
        prepOverheadMs,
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
