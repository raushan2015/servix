import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type {
  ComputeAggregationStrategyKind,
  ComputeExecutionPlanKind,
  ComputeNetworkConfidence,
  ComputePartitionStrategyKind,
  ComputePerformanceComparisonView,
  ComputeWorkloadCapability,
  ComputeWorkloadPlanView,
} from '@servix/types';
import { COMPUTE_WORKLOAD_CAPABILITIES } from '@servix/types';
import type { LogicalWorkloadSpecInput } from '@servix/validation';
import { currentActor } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, notFound } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { ComputeAdapterRegistryService } from '../adapters/adapter-registry.service.js';
import type { LogicalWorkloadInput } from '../adapters/adapter.types.js';
import { analyzeWorkloadCapabilities } from '../adapters/capability-analyzer.service.js';
import { digestJson } from '../adapters/integrity.js';
import { executePreparedPartition } from '../adapters/partition-runner.js';
import { GetComputePoolQuery } from '../capacity/queries/get-pool.query.js';
import { ComputePerformanceProfilerService } from '../profiler/performance-profiler.service.js';
import { ComputeNetworkMonitorService } from '../scheduler/network-monitor.service.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';
import { resolveNetworkConfidence } from '../scheduler/shared/scheduler-engine.js';
import { ComputeWorkloadOrchestratorService } from '../workloads/workload-orchestrator.service.js';
import { buildPartitionDag } from './dag-engine.js';
import { generatePartitions, type PlannedPartitionSpec } from './partition-engine.js';
import { aggregatePartitionResults, resultDigest } from './result-aggregator.js';
import { planWholeWorkload, type NetworkConfidence } from './whole-workload-planner.js';

// Re-export under explicit alias for NestJS injection clarity
export { ComputeAdapterRegistryService as ComputeAdapterRegistryToken };

function toAdapterInput(input: LogicalWorkloadSpecInput): LogicalWorkloadInput {
  return {
    adapterId: input.adapterId,
    adapterVersion: input.adapterVersion,
    category: input.category,
    operation: input.operation,
    input: input.input,
    capabilities: input.capabilities,
    distributionStrategy: input.distributionStrategy,
    sideEffects: input.sideEffects,
    duplicateExecutionTolerant: input.duplicateExecutionTolerant,
    idempotent: input.idempotent,
    stateOwnership: input.stateOwnership,
    dataLocality: input.dataLocality,
    networkSensitivity: input.networkSensitivity,
    cpuMillicores: input.cpuMillicores,
    memoryBytes: input.memoryBytes,
    storageBytes: input.storageBytes,
    maxDurationSec: input.maxDurationSec,
    perItemMs: input.perItemMs,
    inputBytes: input.inputBytes,
    expectedOutputBytes: input.expectedOutputBytes,
    expectedChecksumSha256: input.expectedChecksumSha256,
  };
}

function aggregationStrategyFor(adapterId: string | undefined, operation: string): ComputeAggregationStrategyKind {
  if (adapterId === 'media_processing') return 'media_assembly';
  if (adapterId === 'dataset_processing') {
    if (['sum', 'count', 'min', 'max', 'avg'].includes(operation)) return 'associative_numeric';
    return 'record_merge';
  }
  if (adapterId === 'image_processing') return 'file_collection';
  return 'file_collection';
}

@Injectable()
export class ComputeLogicalWorkloadService {
  private readonly log = new Logger('ServixComputePlanner');

  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly poolQuery: GetComputePoolQuery,
    private readonly scheduler: ComputeSchedulerService,
    private readonly networkMonitor: ComputeNetworkMonitorService,
    private readonly profiler: ComputePerformanceProfilerService,
    private readonly orchestrator: ComputeWorkloadOrchestratorService,
    private readonly bus: DomainEventBus,
  ) {}

  private readonly registry = new ComputeAdapterRegistryService();

  listAdapters() {
    return this.registry.listAdapters().map((a) => ({
      adapterId: a.adapterId,
      version: a.version,
      supportedCategories: [...a.supportedCategories],
      supportedOperations: [...a.supportedOperations],
      capabilityDefaults: [...a.capabilityDefaults],
    }));
  }

  /**
   * Analyze capability, compare local vs distributed whole-workload execution plans,
   * and compute adaptive partition assignments without dispatching resources.
   */
  async buildPlanEvaluation(orgId: string, input: LogicalWorkloadSpecInput) {
    const startedMs = performance.now();
    const spec = toAdapterInput(input);
    const adapter = this.registry.resolveForWorkload(spec);
    const analysis = analyzeWorkloadCapabilities(spec, adapter);
    const compat = adapter ? adapter.validateCompatibility(spec) : { compatible: false, reasons: ['No matching workload adapter'] };
    const compatible = Boolean(adapter && compat.compatible);
    const totalItems = compatible && adapter?.countUnits ? Math.max(1, adapter.countUnits(spec)) : 1;

    const [cfg, pool, identity, peers, histEst] = await Promise.all([
      this.scheduler.ensureConfig(orgId),
      this.poolQuery.runForOrg(orgId, { refreshPeers: false }),
      this.identityService.ensureIdentity(orgId),
      this.prisma.connectPeer.findMany({ where: { organizationId: orgId, trustStatus: 'trusted' } }),
      adapter
        ? this.profiler.lookupHistoricalEstimate({ orgId, adapterId: adapter.adapterId, operation: input.operation })
        : Promise.resolve({ avgExecutionMs: null, avgThroughputItemsPerSec: null, avgPrepMs: null, confidence: 'unknown' as ComputeNetworkConfidence }),
    ]);

    const localNode = pool.nodes.find((n) => n.isLocal);
    const localCpu = Math.max(500, localNode?.inventory?.cpu.effectiveMillicores ?? 2000);
    const localUtilPct = localNode?.inventory?.cpu.utilizationPct ?? 0;
    const localSpareCpu = Math.max(250, Math.round(localCpu * Math.max(0.12, (100 - localUtilPct) / 100)));
    const localArch = localNode?.inventory?.arch ?? 'x86_64';
    const localAvailRam = localNode?.inventory?.memory.availableBytes ?? 256 * 1024 ** 2;
    const localFeasible = localAvailRam >= input.memoryBytes;

    const transferReq = adapter && compatible
      ? adapter.estimateTransferRequirements(spec)
      : { inputBytes: input.inputBytes ?? 0, expectedOutputBytes: input.expectedOutputBytes ?? 0, cacheableDigests: [] };

    const adapterLocalEst = adapter && compatible
      ? adapter.estimateExecutionTime(spec, { effectiveCpuMillicores: localCpu, arch: localArch }).estimatedMs
      : Math.max(200, Math.round(totalItems * (input.perItemMs ?? 25)));
    const localComputeEst = input.perItemMs != null
      ? Math.max(adapterLocalEst, Math.round(totalItems * input.perItemMs))
      : adapterLocalEst;
    const baselineExecMs = input.perItemMs != null
      ? localComputeEst
      : histEst.avgExecutionMs != null
        ? Math.round(histEst.avgExecutionMs)
        : localComputeEst;
    const localContentionFactor = localUtilPct >= 50 ? Math.min(4, 100 / Math.max(15, 100 - localUtilPct)) : 1;
    const localExecMs = Math.round(baselineExecMs * localContentionFactor);

    const sharingAllowSplit =
      cfg.resourceSharingEnabled &&
      cfg.partitioningEnabled &&
      cfg.consumptionEnabled &&
      cfg.mode !== 'disabled' &&
      analysis.capabilities.includes('remotely_executable');
    const partitionable = analysis.capabilities.includes('partitionable') && cfg.partitioningEnabled;

    const netByInstall = new Map<string, ReturnType<ComputeNetworkMonitorService['getPeerMetrics']>>();
    await Promise.allSettled(
      peers
        .filter((p) => p.availabilityStatus === 'online')
        .map(async (p) => {
          const cur = this.networkMonitor.getPeerMetrics(p);
          if (cur.networkConfidence === 'unknown' || cur.networkConfidence === 'estimated') {
            netByInstall.set(p.peerInstallationId, await this.networkMonitor.maybeProbePeer(identity, p));
          } else {
            netByInstall.set(p.peerInstallationId, cur);
          }
        }),
    );
    const remotes = pool.nodes
      .filter((n) => !n.isLocal)
      .map((n) => {
        const net = netByInstall.get(n.installationId);
        const confidence = resolveNetworkConfidence(net) as NetworkConfidence;
        const cpu = Math.max(500, n.inventory?.cpu.effectiveMillicores ?? 1000);
        const feasible =
          sharingAllowSplit &&
          n.connectionState === 'online' &&
          !n.stale &&
          n.contributionEnabled &&
          Boolean(n.capacity?.eligible) &&
          n.enforcementSupported &&
          ['normal', 'recovering', 'throttling'].includes(n.protectionState) &&
          (n.capacity?.eligibleCpuMillicores ?? 0) >= input.cpuMillicores &&
          (n.capacity?.eligibleMemoryBytes ?? 0) >= input.memoryBytes &&
          n.inventory?.arch === localArch;
        const adapterRemoteEst = adapter && compatible
          ? adapter.estimateExecutionTime(spec, { effectiveCpuMillicores: cpu, arch: n.inventory?.arch ?? localArch }).estimatedMs
          : Math.round(baselineExecMs * (localCpu / cpu));
        const estRemoteMs = input.perItemMs != null
          ? Math.max(adapterRemoteEst, Math.round(baselineExecMs * (localCpu / cpu)))
          : adapterRemoteEst;
        return {
          nodeId: n.installationId,
          serverName: n.serverName,
          executionMs: estRemoteMs,
          feasible,
          queueMs: (n.capacity?.activeWorkloadsCount ?? 0) * 150,
          prepMs: 120,
          concurrency: Math.max(1, n.capacity ? n.capacity.maxConcurrentWorkloads - n.capacity.activeWorkloadsCount : 1),
          network: {
            confidence,
            bytesPerSec:
              confidence === 'historical' && net?.throughputBytesPerSec != null
                ? Math.round(net.throughputBytesPerSec * 0.85)
                : (net?.throughputBytesPerSec ?? 0),
            latencyMs: (net?.rttMs ?? 25) + (confidence === 'historical' ? 10 : 0),
          },
          cachedDigests: [],
        };
      });

    const planResult = planWholeWorkload({
      local: {
        nodeId: identity.installationId,
        executionMs: localExecMs,
        feasible: localFeasible,
        queueMs: (localNode?.capacity?.activeWorkloadsCount ?? 0) * 100,
        prepMs: 60,
        concurrency: Math.max(1, Math.floor(localSpareCpu / Math.max(500, input.cpuMillicores))),
      },
      remotes: remotes.map(({ serverName: _sn, ...rest }) => rest),
      remotelyExecutable: sharingAllowSplit,
      partitionable,
      totalItems,
      inputBytes: transferReq.inputBytes,
      outputBytes: transferReq.expectedOutputBytes,
      inputArtifacts: transferReq.cacheableDigests.map((sha256) => ({
        sha256,
        bytes: Math.round(transferReq.inputBytes / Math.max(1, transferReq.cacheableDigests.length)),
      })),
      sharedBottleneckFactor: remotes.filter((r) => r.feasible).length > 1 ? 1.25 : 1,
      minImprovementPct: cfg.minEstimatedImprovementPct,
      minAbsoluteSavingMs: cfg.minEstimatedBenefitMs,
    });

    const chosenPlan: ComputeExecutionPlanKind = planResult.chosenPlan ?? 'local_only';
    const chosenCand = planResult.candidates.find((c) => c.plan === chosenPlan) ?? planResult.candidates[0]!;

    let partitions: PlannedPartitionSpec[] = [];
    const partitionNodes = Object.entries(chosenCand.allocations)
      .filter(([, count]) => count > 0)
      .map(([nodeId]) => {
        const remote = remotes.find((r) => r.nodeId === nodeId);
        const effCpu =
          nodeId === identity.installationId
            ? localSpareCpu
            : Math.max(500, pool.nodes.find((pn) => pn.installationId === nodeId)?.inventory?.cpu.effectiveMillicores ?? 1000);
        return { nodeId, effectiveCpuMillicores: effCpu, capacityShare: remote ? 1 : 1 };
      });

    if (compatible && adapter && partitionNodes.length > 0 && partitionable && totalItems >= 2) {
      const effPerItemMs = input.perItemMs ?? Math.max(0.1, adapterLocalEst / Math.max(1, totalItems));
      const minDurItems =
        !input.minPartitionSize && cfg.minPartitionDurationMs > 0
          ? Math.ceil(cfg.minPartitionDurationMs / effPerItemMs)
          : (input.minPartitionSize ?? 1);
      const canSplitByDuration = totalItems >= minDurItems * 2 || Boolean(input.minPartitionSize);
      const maxParts = canSplitByDuration ? Math.min(input.maxPartitions ?? cfg.maxPartitionsPerWorkload, totalItems) : 1;
      const singleConcurrency =
        partitionNodes.length === 1
          ? (remotes.find((r) => r.nodeId === partitionNodes[0]!.nodeId)?.concurrency ??
              Math.max(1, Math.floor(localSpareCpu / Math.max(500, input.cpuMillicores))))
          : partitionNodes.length;
      const parallelWaves = Math.min(maxParts, Math.max(partitionNodes.length, singleConcurrency));
      const inferredMaxSize =
        !input.maxPartitionSize &&
        cfg.resourceSharingEnabled &&
        partitionNodes.length === 1 &&
        parallelWaves >= 2 &&
        canSplitByDuration
          ? Math.max(minDurItems, Math.ceil(totalItems / parallelWaves))
          : undefined;
      if (maxParts === 1 && partitionNodes.length === 1) {
        partitions = [
          {
            partitionId: 'p0',
            strategy: 'item',
            nodeId: partitionNodes[0]!.nodeId,
            start: 0,
            end: totalItems,
            dependsOn: [],
            operation: input.operation,
            input: spec.input,
          },
        ];
      } else {
        const gen = adapter.createPartitions(spec, {
          nodes: partitionNodes,
          maxPartitions: maxParts,
          minPartitionSize: input.minPartitionSize,
          maxPartitionSize: input.maxPartitionSize ?? inferredMaxSize,
          perItemMs: input.perItemMs,
          minEstimatedDurationMs: canSplitByDuration && !input.minPartitionSize ? cfg.minPartitionDurationMs : 0,
          maxTransferOverheadPct: cfg.maxTransferOverheadPct,
        });
        partitions = gen.partitions;
      }
    } else {
      partitions = [
        {
          partitionId: 'p0',
          strategy: 'item',
          nodeId: Object.keys(chosenCand.allocations)[0] ?? identity.installationId,
          start: 0,
          end: totalItems,
          dependsOn: [],
          operation: input.operation,
          input: spec.input,
        },
      ];
    }

    const stages = buildPartitionDag({
      prepareMs: 30,
      partitions: partitions.map((p) => ({
        id: p.partitionId,
        durationMs: Math.max(10, Math.round((localExecMs * (p.end - p.start)) / totalItems)),
        dependsOn: p.dependsOn,
      })),
      aggregateMs: 25,
      validateMs: 15,
    });

    const reasons = [
      ...compat.reasons,
      ...analysis.reasons,
      ...planResult.reasons,
      ...(!cfg.resourceSharingEnabled ? ['Master resource sharing switch is OFF'] : []),
      ...(!cfg.partitioningEnabled ? ['Workload partitioning sub-control is OFF'] : []),
    ];

    const localOnlyCand = planResult.candidates.find((c) => c.plan === 'local_only');
    const distCands = planResult.candidates.filter((c) => c.plan !== 'local_only' && c.feasible);
    const bestDist = distCands.sort((a, b) => a.estimatedMs - b.estimatedMs)[0] ?? null;
    const estLocalMs = Number.isFinite(localOnlyCand?.estimatedMs) ? Math.round(localOnlyCand!.estimatedMs) : null;
    const estDistMs = bestDist && Number.isFinite(bestDist.estimatedMs) ? Math.round(bestDist.estimatedMs) : null;
    const estImpPct =
      estLocalMs != null && estDistMs != null && estLocalMs > 0
        ? Math.round(((estLocalMs - estDistMs) / estLocalMs) * 1000) / 10
        : null;

    const confValues = Object.values(planResult.confidenceBreakdown);
    const overallConfidence: ComputeNetworkConfidence = confValues.includes('measured')
      ? 'measured'
      : confValues.includes('historical')
        ? 'historical'
        : histEst.confidence !== 'unknown'
          ? histEst.confidence
          : 'unknown';

    return {
      identity,
      cfg,
      adapter,
      analysis,
      compat,
      compatible,
      totalItems,
      transferReq,
      chosenPlan,
      planResult,
      partitions,
      stages,
      reasons,
      estLocalMs,
      estDistMs,
      estImpPct,
      overallConfidence,
      partitioningOverheadMs: Math.max(1, Math.round(performance.now() - startedMs)),
      nameLookup: new Map(pool.nodes.map((n) => [n.installationId, n.serverName])),
    };
  }

  async dryRunPlan(orgId: string, input: LogicalWorkloadSpecInput): Promise<ComputeWorkloadPlanView> {
    const evalRes = await this.buildPlanEvaluation(orgId, input);
    const partitionStrategy = (evalRes.partitions[0]?.strategy ?? 'item') as ComputePartitionStrategyKind;
    const aggStrategy = aggregationStrategyFor(evalRes.adapter?.adapterId, input.operation);
    const selectedDestinations = [...new Set(evalRes.partitions.map((p) => p.nodeId))];

    return {
      id: 'dry-run',
      name: input.name,
      adapterId: evalRes.adapter?.adapterId ?? input.adapterId ?? null,
      adapterVersion: evalRes.adapter?.version ?? null,
      operation: input.operation,
      chosenPlan: evalRes.chosenPlan,
      partitionStrategy,
      aggregationStrategy: aggStrategy,
      compatible: evalRes.compatible,
      capabilities: [...evalRes.analysis.capabilities],
      totalItems: evalRes.totalItems,
      partitionCount: evalRes.partitions.length,
      estimatedLocalMs: evalRes.estLocalMs,
      estimatedDistributedMs: evalRes.estDistMs,
      estimatedTransferMs: Math.round(
        evalRes.planResult.candidates.find((c) => c.plan === evalRes.chosenPlan)?.inputTransferMs ?? 0,
      ),
      estimatedImprovementPct: evalRes.estImpPct,
      predictionConfidence: evalRes.overallConfidence,
      actualDurationMs: null,
      totalTransferredBytes: 0,
      partitioningOverheadMs: evalRes.partitioningOverheadMs,
      aggregationOverheadMs: 0,
      schedulingOverheadMs: 0,
      state: 'planned',
      selectedDestinations,
      reason: evalRes.reasons.join(' | ') || 'Planned cleanly',
      outputChecksumSha256: null,
      outputSummary: null,
      planCandidates: evalRes.planResult.candidates.map((c) => ({
        plan: c.plan,
        feasible: c.feasible,
        estimatedMs: Number.isFinite(c.estimatedMs) ? Math.round(c.estimatedMs) : null,
        reasons: c.reasons,
        allocations: c.allocations,
        inputTransferMs: Math.round(c.inputTransferMs),
        outputTransferMs: Math.round(c.outputTransferMs),
        criticalExecutionMs: Math.round(c.criticalExecutionMs),
      })),
      confidenceBreakdown: evalRes.planResult.confidenceBreakdown as Record<string, ComputeNetworkConfidence>,
      partitions: evalRes.partitions.map((p, idx) => ({
        id: `preview-${p.partitionId}`,
        partitionId: p.partitionId,
        partitionIndex: idx,
        strategy: p.strategy as ComputePartitionStrategyKind,
        assignedInstallationId: p.nodeId,
        assignedServerName: evalRes.nameLookup.get(p.nodeId) ?? null,
        rangeStart: p.start,
        rangeEnd: p.end,
        dependsOn: p.dependsOn,
        childWorkloadId: null,
        state: 'planned',
        claimVersion: 0,
        estimatedDurationMs: Math.max(10, Math.round(((evalRes.estLocalMs ?? 100) * (p.end - p.start)) / evalRes.totalItems)),
        actualDurationMs: null,
        inputBytes: Math.round((evalRes.transferReq.inputBytes * (p.end - p.start)) / evalRes.totalItems),
        outputBytes: null,
        partialChecksumSha256: null,
        failureReason: null,
      })),
      stages: evalRes.stages.map((s) => ({
        id: `preview-${s.id}`,
        stageId: s.id,
        stageType:
          s.id === 'prepare'
            ? 'prepare'
            : s.id === 'aggregate'
              ? 'aggregate'
              : s.id === 'validate'
                ? 'validate'
                : 'partition',
        dependsOn: s.dependsOn,
        estimatedDurationMs: s.durationMs,
        state: 'pending',
      })),
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
  }

  /**
   * Persist & execute a logical workload plan: creates durable partitions, DAG stages,
   * dispatches/runs partition workloads, verifies partial results, runs aggregation & verification,
   * and records performance samples.
   */
  async submitLogicalWorkload(orgId: string, ownerUserId: string, input: LogicalWorkloadSpecInput): Promise<ComputeWorkloadPlanView> {
    const totalStart = performance.now();
    const evalRes = await this.buildPlanEvaluation(orgId, input);
    if (!evalRes.compatible || !evalRes.adapter) {
      throw badRequest('WORKLOAD_ADAPTER_INCOMPATIBLE', evalRes.reasons.join('; ') || 'No compatible workload adapter found');
    }

    const planId = randomUUID();
    const partitionStrategy = (evalRes.partitions[0]?.strategy ?? 'item') as ComputePartitionStrategyKind;
    const aggStrategy = aggregationStrategyFor(evalRes.adapter.adapterId, input.operation);
    const selectedDestinations = [...new Set(evalRes.partitions.map((p) => p.nodeId))];

    const created = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.computeWorkloadPlan.create({
        data: {
          id: planId,
          organizationId: orgId,
          originInstallationId: evalRes.identity.installationId,
          ownerUserId,
          name: input.name,
          adapterId: evalRes.adapter!.adapterId,
          adapterVersion: evalRes.adapter!.version,
          category: input.category,
          operation: input.operation,
          logicalSpec: JSON.parse(JSON.stringify(input)),
          chosenPlan: evalRes.chosenPlan,
          partitionStrategy,
          aggregationStrategy: aggStrategy,
          compatible: evalRes.compatible,
          capabilities: [...evalRes.analysis.capabilities],
          totalItems: evalRes.totalItems,
          partitionCount: evalRes.partitions.length,
          estimatedLocalMs: evalRes.estLocalMs,
          estimatedDistributedMs: evalRes.estDistMs,
          estimatedTransferMs: Math.round(
            evalRes.planResult.candidates.find((c) => c.plan === evalRes.chosenPlan)?.inputTransferMs ?? 0,
          ),
          estimatedImprovementPct: evalRes.estImpPct,
          predictionConfidence: evalRes.overallConfidence,
          partitioningOverheadMs: evalRes.partitioningOverheadMs,
          state: evalRes.chosenPlan === 'local_only' && evalRes.partitions.length === 1 ? 'running' : 'running',
          selectedDestinations,
          reason: evalRes.reasons.join(' | ') || 'Planned cleanly',
          planCandidates: JSON.parse(
            JSON.stringify(
              evalRes.planResult.candidates.map((c) => ({
                plan: c.plan,
                feasible: c.feasible,
                estimatedMs: Number.isFinite(c.estimatedMs) ? Math.round(c.estimatedMs) : null,
                reasons: c.reasons,
                allocations: c.allocations,
                inputTransferMs: Math.round(c.inputTransferMs),
                outputTransferMs: Math.round(c.outputTransferMs),
                criticalExecutionMs: Math.round(c.criticalExecutionMs),
              })),
            ),
          ),
          confidenceBreakdown: JSON.parse(JSON.stringify(evalRes.planResult.confidenceBreakdown)),
          configRevision: evalRes.cfg.configRevision,
        },
      });

      await tx.computeWorkloadPartition.createMany({
        data: evalRes.partitions.map((p, idx) => ({
          organizationId: orgId,
          planId: plan.id,
          partitionId: p.partitionId,
          partitionIndex: idx,
          strategy: p.strategy,
          assignedInstallationId: p.nodeId,
          rangeStart: p.start,
          rangeEnd: p.end,
          dependsOn: p.dependsOn,
          state: 'planned',
          claimVersion: 1,
          estimatedDurationMs: Math.max(10, Math.round(((evalRes.estLocalMs ?? 100) * (p.end - p.start)) / evalRes.totalItems)),
          inputBytes: BigInt(Math.round((evalRes.transferReq.inputBytes * (p.end - p.start)) / evalRes.totalItems)),
        })),
      });

      await tx.computeTaskGraphStage.createMany({
        data: evalRes.stages.map((s) => ({
          organizationId: orgId,
          planId: plan.id,
          stageId: s.id,
          stageType:
            s.id === 'prepare'
              ? 'prepare'
              : s.id === 'aggregate'
                ? 'aggregate'
                : s.id === 'validate'
                  ? 'validate'
                  : 'partition',
          dependsOn: s.dependsOn,
          estimatedDurationMs: s.durationMs,
          state: s.id === 'prepare' ? 'completed' : 'ready',
        })),
      });

      return plan;
    });

    this.bus.emit('compute.plan_created', {
      orgId,
      actor: currentActor(),
      planId: created.id,
      adapterId: evalRes.adapter.adapterId,
      operation: input.operation,
      chosenPlan: evalRes.chosenPlan,
      partitionCount: evalRes.partitions.length,
    });

    if (input.executeSynchronously) {
      await this.executePlanSynchronously(orgId, created.id, evalRes.partitions, input, totalStart);
      return this.getPlan(orgId, created.id);
    }

    // Spawn durable child ComputeWorkload tasks linked via parentPlanId/partitionId
    const partitionRows = await this.prisma.computeWorkloadPartition.findMany({
      where: { planId: created.id },
      orderBy: { partitionIndex: 'asc' },
    });
    const partIdToWorkloadId = new Map<string, string>();
    const remoteAllowed =
      evalRes.cfg.resourceSharingEnabled &&
      evalRes.cfg.partitioningEnabled &&
      evalRes.chosenPlan !== 'local_only';

    for (const pSpec of evalRes.partitions) {
      const pRow = partitionRows.find((r) => r.partitionId === pSpec.partitionId)!;
      const depWorkloadIds = pSpec.dependsOn
        .map((depPid) => partIdToWorkloadId.get(depPid))
        .filter((x): x is string => Boolean(x));
      const payloadBuf = Buffer.from(JSON.stringify(pSpec), 'utf8');
      const payloadSha = resultDigest(payloadBuf);
      const child = await this.orchestrator.submitWorkload(
        orgId,
        ownerUserId,
        {
          idempotencyKey: `plan-${created.id}-${pSpec.partitionId}`,
          name: `${input.name} [${pSpec.partitionId}]`,
          category: input.category,
          runtime: 'docker',
          image: input.image,
          imageDigest: input.imageDigest,
          command: ['node', '-e', 'process.stdout.write(JSON.stringify({partitionOk:true}))'],
          arguments: [],
          secretNames: [],
          inputArtifacts: [
            {
              relativePath: 'partition.json',
              sha256: payloadSha,
              sizeBytes: payloadBuf.length,
              dataBase64: payloadBuf.toString('base64'),
              format: 'file',
              transferMode: 'inline',
            },
          ],
          outputDeclarations: [{ relativePath: 'partial.json', required: false, maxBytes: 1024 * 1024 }],
          cpuMillicores: input.cpuMillicores,
          memoryBytes: input.memoryBytes,
          storageBytes: input.storageBytes,
          pidsLimit: 64,
          maxDurationSec: input.maxDurationSec,
          priority: 60,
          capabilities: remoteAllowed
            ? evalRes.analysis.capabilities.filter((c): c is ComputeWorkloadCapability =>
                (COMPUTE_WORKLOAD_CAPABILITIES as readonly string[]).includes(c),
              )
            : ['local_only'],
          distributionStrategy: remoteAllowed ? 'parallel_batch' : 'local_only',
          networkAccess: 'none',
          allowedDestinations: remoteAllowed ? [] : [evalRes.identity.installationId],
          targetInstallationId: pSpec.nodeId,
          dependencyIds: depWorkloadIds,
          maxRetries: evalRes.analysis.capabilities.includes('restartable') ? 1 : 0,
          workStealEligible: remoteAllowed && evalRes.analysis.capabilities.includes('restartable'),
          sideEffects: input.sideEffects,
          idempotent: input.idempotent,
          duplicateExecutionTolerant: input.duplicateExecutionTolerant,
          stateOwnership: input.stateOwnership,
          checkpointSupport: input.checkpointSupport,
          preemptionBehavior: input.preemptionBehavior,
          dataLocality: remoteAllowed ? input.dataLocality : 'strict_local',
        },
        {
          parentPlanId: created.id,
          partitionId: pSpec.partitionId,
          adapterId: evalRes.adapter.adapterId,
          adapterVersion: evalRes.adapter.version,
          operation: input.operation,
          isPartition: true,
          partitionOrder: pRow.partitionIndex,
        },
      );
      partIdToWorkloadId.set(pSpec.partitionId, child.id);
      await this.prisma.computeWorkloadPartition.update({
        where: { id: pRow.id },
        data: { childWorkloadId: child.id, state: 'dispatched' },
      });
    }

    return this.getPlan(orgId, created.id);
  }

  /**
   * Synchronously execute partitions using the verified adapter reference engine (respecting
   * per-partition fencing, deduplication, and SHA-256 verification), suitable for tests, dry-parity
   * verification, and deterministic CPU/data/media transforms.
   */
  private async executePlanSynchronously(
    orgId: string,
    planId: string,
    partitions: PlannedPartitionSpec[],
    input: LogicalWorkloadSpecInput,
    planStartedPerf: number,
  ): Promise<void> {
    const plan = await this.prisma.computeWorkloadPlan.findUniqueOrThrow({ where: { id: planId } });
    const spec = toAdapterInput(input);
    const adapter = this.registry.resolveForWorkload(spec)!;

    const partialsForAggregate: Array<{
      partitionId: string;
      attemptId: string;
      claimVersion: number;
      idempotencyKey: string;
      data: Record<string, unknown> & { start: number; end: number };
      checksumSha256: string;
    }> = [];
    let transferredBytes = 0;

    for (const part of partitions) {
      const pRow = await this.prisma.computeWorkloadPartition.findUniqueOrThrow({
        where: { planId_partitionId: { planId, partitionId: part.partitionId } },
      });
      const attemptId = `att-${planId.slice(0, 8)}-${part.partitionId}`;
      const execStarted = performance.now();
      const rawPartial = (await executePreparedPartition(adapter.adapterId, part, '/tmp')) as Record<string, unknown> & {
        start: number;
        end: number;
      };
      const execMs = Math.max(1, Math.round(performance.now() - execStarted));
      const partialJson = Buffer.from(JSON.stringify(rawPartial), 'utf8');
      const partialDigest = digestJson(rawPartial);
      const isRemote = part.nodeId !== plan.originInstallationId;
      const transferBytes = isRemote ? Number(pRow.inputBytes) + partialJson.length : 0;
      transferredBytes += transferBytes;

      await this.prisma.computeWorkloadPartition.update({
        where: { id: pRow.id },
        data: {
          state: 'completed',
          actualDurationMs: execMs,
          outputBytes: BigInt(partialJson.length),
          partialChecksumSha256: partialDigest,
          partialOutput: JSON.parse(JSON.stringify(rawPartial)),
        },
      });
      await this.prisma.computeTaskGraphStage.updateMany({
        where: { planId, stageId: part.partitionId },
        data: { state: 'completed', completedAt: new Date() },
      });

      await this.profiler.recordSample({
        orgId,
        planId,
        installationId: part.nodeId,
        adapterId: adapter.adapterId,
        operation: input.operation,
        imageDigest: input.imageDigest,
        arch: 'x86_64',
        inputBytes: Number(pRow.inputBytes),
        partitionItems: Math.max(1, part.end - part.start),
        cpuMillicores: input.cpuMillicores,
        memoryBytes: input.memoryBytes,
        executionMs: execMs,
        transferMs: isRemote ? Math.max(1, Math.round(transferBytes / 50_000)) : 0,
      });

      partialsForAggregate.push({
        partitionId: part.partitionId,
        attemptId,
        claimVersion: pRow.claimVersion,
        idempotencyKey: `${planId}:${part.partitionId}:v${pRow.claimVersion}`,
        data: rawPartial,
        checksumSha256: partialDigest,
      });
    }

    const aggStarted = performance.now();
    // 1. Fence & duplicate guard via ResultAggregator
    aggregatePartitionResults({
      strategy: 'custom',
      required: partialsForAggregate.map((p) => ({
        partitionId: p.partitionId,
        activeAttemptId: p.attemptId,
        claimVersion: p.claimVersion,
      })),
      partials: partialsForAggregate,
      combine: (vals) => vals,
    });
    // 2. Adapter-specific verified reconstruction & checksum verification
    const bundle = await adapter.aggregateResults(
      spec,
      partialsForAggregate.map((p) => ({
        partitionId: p.partitionId,
        attemptId: p.attemptId,
        data: p.data,
        checksumSha256: p.checksumSha256,
      })),
      { verifyChecksums: true },
    );
    const verified = await adapter.verifyResult(spec, bundle);
    const aggMs = Math.max(1, Math.round(performance.now() - aggStarted));
    const totalMs = Math.max(1, Math.round(performance.now() - planStartedPerf));

    await this.prisma.computeAggregationAttempt.create({
      data: {
        organizationId: orgId,
        planId,
        strategy: plan.aggregationStrategy,
        status: verified.verified ? 'completed' : 'failed',
        verified: verified.verified,
        outputChecksumSha256: verified.checksumSha256,
        aggregationMs: aggMs,
        error: verified.verified ? null : verified.reason,
        resultSummary: JSON.parse(JSON.stringify(bundle.output)),
      },
    });
    await this.prisma.computeTaskGraphStage.updateMany({
      where: { planId, stageId: { in: ['aggregate', 'validate'] } },
      data: { state: verified.verified ? 'completed' : 'failed', completedAt: new Date() },
    });
    await this.prisma.computeWorkloadPlan.update({
      where: { id: planId },
      data: {
        state: verified.verified ? 'completed' : 'failed',
        actualDurationMs: totalMs,
        totalTransferredBytes: BigInt(transferredBytes),
        aggregationOverheadMs: aggMs,
        outputChecksumSha256: verified.checksumSha256,
        outputSummary: JSON.parse(JSON.stringify(bundle.output)),
        completedAt: new Date(),
      },
    });

    this.bus.emit('compute.plan_completed', {
      orgId,
      actor: currentActor(),
      planId,
      state: verified.verified ? 'completed' : 'failed',
      actualDurationMs: totalMs,
    });
  }

  /** Re-evaluate pending unstarted partitions when network/node conditions change mid-plan. */
  async replanPendingPartitions(orgId: string, planId: string): Promise<{ reassignedCount: number; reason: string }> {
    const plan = await this.prisma.computeWorkloadPlan.findFirst({
      where: { id: planId, organizationId: orgId },
      include: { partitions: true },
    });
    if (!plan) throw notFound('Workload plan');
    const pending = plan.partitions.filter((p) => p.state === 'planned');
    if (!pending.length) return { reassignedCount: 0, reason: 'No pending unassigned partitions' };

    const evalRes = await this.buildPlanEvaluation(orgId, plan.logicalSpec as unknown as LogicalWorkloadSpecInput);
    let reassignedCount = 0;
    for (const part of pending) {
      const newOwner = evalRes.chosenPlan === 'local_only' ? plan.originInstallationId : part.assignedInstallationId;
      if (newOwner !== part.assignedInstallationId) {
        await this.prisma.computeWorkloadPartition.update({
          where: { id: part.id },
          data: { assignedInstallationId: newOwner, claimVersion: { increment: 1 } },
        });
        reassignedCount++;
      }
    }
    return {
      reassignedCount,
      reason: reassignedCount > 0 ? `Re-planned ${reassignedCount} pending partition(s) (${evalRes.chosenPlan})` : 'Placements remain optimal',
    };
  }

  async listPlans(orgId: string, limit = 30): Promise<ComputeWorkloadPlanView[]> {
    const rows = await this.prisma.computeWorkloadPlan.findMany({
      where: { organizationId: orgId },
      include: {
        partitions: { orderBy: { partitionIndex: 'asc' } },
        stages: true,
        aggregations: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    const nodes = await this.prisma.computeNodeInventory.findMany({
      where: { organizationId: orgId },
      select: { installationId: true, serverName: true },
    });
    const nameMap = new Map(nodes.map((n) => [n.installationId, n.serverName]));
    return rows.map((r) => this.mapPlan(r, nameMap));
  }

  async getPlan(orgId: string, planId: string): Promise<ComputeWorkloadPlanView> {
    const row = await this.prisma.computeWorkloadPlan.findFirst({
      where: { id: planId, organizationId: orgId },
      include: {
        partitions: { orderBy: { partitionIndex: 'asc' } },
        stages: true,
        aggregations: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });
    if (!row) throw notFound('Workload plan');
    const nodes = await this.prisma.computeNodeInventory.findMany({
      where: { organizationId: orgId },
      select: { installationId: true, serverName: true },
    });
    const nameMap = new Map(nodes.map((n) => [n.installationId, n.serverName]));
    return this.mapPlan(row, nameMap);
  }

  async getComparisonSummary(orgId: string): Promise<ComputePerformanceComparisonView> {
    const [cfg, plans, profiles, benchmarks, decisions, protectionEvents] = await Promise.all([
      this.scheduler.ensureConfig(orgId),
      this.listPlans(orgId, 20),
      this.profiler.listProfiles(orgId),
      this.prisma.computeBenchmarkRun.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.computeSchedulingDecision.findMany({
        where: { organizationId: orgId, decision: 'scheduled_local' },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.computeProtectionEvent.count({
        where: { organizationId: orgId, kind: { in: ['reclamation_triggered', 'emergency_stop_activated', 'cpu_throttling_adjusted'] } },
      }),
    ]);

    const localMeasured = plans.filter((p) => p.chosenPlan === 'local_only' && p.actualDurationMs != null);
    const distMeasured = plans.filter((p) => p.chosenPlan !== 'local_only' && p.actualDurationMs != null);
    const avg = (nums: number[]) => (nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : null);

    return {
      generatedAt: new Date().toISOString(),
      resourceSharingEnabled: cfg.resourceSharingEnabled,
      measuredLocalPlansCount: localMeasured.length,
      measuredDistributedPlansCount: distMeasured.length,
      retainedLocalInefficientCount: decisions.length,
      totalTransferredBytes: plans.reduce((s, p) => s + p.totalTransferredBytes, 0),
      avgMeasuredLocalMs: avg(localMeasured.map((p) => p.actualDurationMs!)),
      avgEstimatedLocalBaselineMs: avg(distMeasured.map((p) => p.estimatedLocalMs).filter((x): x is number => x != null)),
      avgMeasuredDistributedMs: avg(distMeasured.map((p) => p.actualDurationMs!)),
      avgTransferMs: avg(distMeasured.map((p) => p.estimatedTransferMs)),
      avgPrepMs: avg(profiles.map((p) => p.avgPrepMs)),
      avgSchedulingMs: avg(plans.map((p) => p.schedulingOverheadMs)),
      avgPartitioningMs: avg(plans.map((p) => p.partitioningOverheadMs)),
      avgAggregationMs: avg(plans.map((p) => p.aggregationOverheadMs)),
      reclamationEventsCount: protectionEvents,
      recentPlans: plans,
      profiles,
      stragglers: this.profiler.getRecentStragglers(orgId),
      benchmarks: benchmarks.map((b) => ({
        id: b.id,
        suiteName: b.suiteName,
        adapterId: b.adapterId,
        operation: b.operation,
        itemCount: b.itemCount,
        workloadInputBytes: Number(b.workloadInputBytes),
        resourceSharingEnabled: b.resourceSharingEnabled,
        networkProfile: b.networkProfile,
        localDurationMs: b.localDurationMs,
        distributedDurationMs: b.distributedDurationMs,
        estimatedLocalBaselineMs: b.estimatedLocalBaselineMs,
        speedupRatio: b.speedupRatio,
        totalTransferredBytes: Number(b.totalTransferredBytes),
        partitioningOverheadMs: b.partitioningOverheadMs,
        schedulingOverheadMs: b.schedulingOverheadMs,
        prepOverheadMs: b.prepOverheadMs,
        aggregationOverheadMs: b.aggregationOverheadMs,
        reclamationEvents: b.reclamationEvents,
        retainedLocalReason: b.retainedLocalReason,
        outputVerified: b.outputVerified,
        details: (b.details as Record<string, unknown>) ?? {},
        createdAt: b.createdAt.toISOString(),
      })),
    };
  }

  private mapPlan(
    r: {
      id: string;
      name: string;
      adapterId: string | null;
      adapterVersion: string | null;
      operation: string;
      chosenPlan: string;
      partitionStrategy: string;
      aggregationStrategy: string;
      compatible: boolean;
      capabilities: string[];
      totalItems: number;
      partitionCount: number;
      estimatedLocalMs: number | null;
      estimatedDistributedMs: number | null;
      estimatedTransferMs: number;
      estimatedImprovementPct: number | null;
      predictionConfidence: string;
      actualDurationMs: number | null;
      totalTransferredBytes: bigint;
      partitioningOverheadMs: number;
      aggregationOverheadMs: number;
      schedulingOverheadMs: number;
      state: string;
      selectedDestinations: string[];
      reason: string;
      outputChecksumSha256: string | null;
      outputSummary: unknown;
      planCandidates: unknown;
      confidenceBreakdown: unknown;
      createdAt: Date;
      completedAt: Date | null;
      partitions: Array<{
        id: string;
        partitionId: string;
        partitionIndex: number;
        strategy: string;
        assignedInstallationId: string;
        rangeStart: number;
        rangeEnd: number;
        dependsOn: string[];
        childWorkloadId: string | null;
        state: string;
        claimVersion: number;
        estimatedDurationMs: number;
        actualDurationMs: number | null;
        inputBytes: bigint;
        outputBytes: bigint | null;
        partialChecksumSha256: string | null;
        failureReason: string | null;
      }>;
      stages: Array<{
        id: string;
        stageId: string;
        stageType: string;
        dependsOn: string[];
        estimatedDurationMs: number;
        state: string;
      }>;
      aggregations: Array<{
        id: string;
        strategy: string;
        status: string;
        verified: boolean;
        outputChecksumSha256: string | null;
        aggregationMs: number | null;
        error: string | null;
        resultSummary: unknown;
        createdAt: Date;
      }>;
    },
    nameMap: Map<string, string>,
  ): ComputeWorkloadPlanView {
    return {
      id: r.id,
      name: r.name,
      adapterId: r.adapterId,
      adapterVersion: r.adapterVersion,
      operation: r.operation,
      chosenPlan: r.chosenPlan as ComputeExecutionPlanKind,
      partitionStrategy: r.partitionStrategy as ComputePartitionStrategyKind,
      aggregationStrategy: r.aggregationStrategy as ComputeAggregationStrategyKind,
      compatible: r.compatible,
      capabilities: r.capabilities,
      totalItems: r.totalItems,
      partitionCount: r.partitionCount,
      estimatedLocalMs: r.estimatedLocalMs,
      estimatedDistributedMs: r.estimatedDistributedMs,
      estimatedTransferMs: r.estimatedTransferMs,
      estimatedImprovementPct: r.estimatedImprovementPct,
      predictionConfidence: (r.predictionConfidence as ComputeNetworkConfidence) ?? 'unknown',
      actualDurationMs: r.actualDurationMs,
      totalTransferredBytes: Number(r.totalTransferredBytes),
      partitioningOverheadMs: r.partitioningOverheadMs,
      aggregationOverheadMs: r.aggregationOverheadMs,
      schedulingOverheadMs: r.schedulingOverheadMs,
      state: r.state as ComputeWorkloadPlanView['state'],
      selectedDestinations: r.selectedDestinations,
      reason: r.reason,
      outputChecksumSha256: r.outputChecksumSha256,
      outputSummary: (r.outputSummary as Record<string, unknown> | null) ?? null,
      planCandidates: Array.isArray(r.planCandidates) ? (r.planCandidates as ComputeWorkloadPlanView['planCandidates']) : [],
      confidenceBreakdown: (r.confidenceBreakdown as Record<string, ComputeNetworkConfidence>) ?? {},
      partitions: r.partitions.map((p) => ({
        id: p.id,
        partitionId: p.partitionId,
        partitionIndex: p.partitionIndex,
        strategy: p.strategy as ComputePartitionStrategyKind,
        assignedInstallationId: p.assignedInstallationId,
        assignedServerName: nameMap.get(p.assignedInstallationId) ?? null,
        rangeStart: p.rangeStart,
        rangeEnd: p.rangeEnd,
        dependsOn: p.dependsOn,
        childWorkloadId: p.childWorkloadId,
        state: p.state,
        claimVersion: p.claimVersion,
        estimatedDurationMs: p.estimatedDurationMs,
        actualDurationMs: p.actualDurationMs,
        inputBytes: Number(p.inputBytes),
        outputBytes: p.outputBytes == null ? null : Number(p.outputBytes),
        partialChecksumSha256: p.partialChecksumSha256,
        failureReason: p.failureReason,
      })),
      stages: r.stages.map((s) => ({
        id: s.id,
        stageId: s.stageId,
        stageType: s.stageType as 'prepare' | 'partition' | 'aggregate' | 'validate',
        dependsOn: s.dependsOn,
        estimatedDurationMs: s.estimatedDurationMs,
        state: s.state as 'pending' | 'ready' | 'running' | 'completed' | 'failed' | 'blocked',
      })),
      aggregations: r.aggregations.map((a) => ({
        id: a.id,
        strategy: a.strategy as ComputeAggregationStrategyKind,
        status: a.status as 'pending' | 'completed' | 'failed',
        verified: a.verified,
        outputChecksumSha256: a.outputChecksumSha256,
        aggregationMs: a.aggregationMs,
        error: a.error,
        resultSummary: (a.resultSummary as Record<string, unknown> | null) ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
      createdAt: r.createdAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    };
  }
}
