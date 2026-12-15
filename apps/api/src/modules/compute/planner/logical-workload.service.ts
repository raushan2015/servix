// Author: RAUSHAN KUMAR CHAUDHARY
import { canConsumeRemote } from '../scheduler/shared/remote-consumption.js';
import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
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
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { ComputeAdapterRegistryService } from '../adapters/adapter-registry.service.js';
import type { LogicalWorkloadInput } from '../adapters/adapter.types.js';
import { analyzeWorkloadCapabilities } from '../adapters/capability-analyzer.js';
import { RUNNER_BUNDLE_BASE64, RUNNER_BUNDLE_BYTES, RUNNER_BUNDLE_SHA256 } from '../adapters/generated-runner.js';
import { digestJson } from '../adapters/integrity.js';
import { executePreparedPartition } from '../adapters/partition-runner.js';
import { GetComputePoolQuery } from '../capacity/queries/get-pool.query.js';
import { ComputePerformanceProfilerService } from '../profiler/performance-profiler.service.js';
import { ComputeNetworkMonitorService } from '../scheduler/network-monitor.service.js';
import { localWorkloadLimit } from '../shared/compute-calculator.js';
import { ComputeSchedulerService } from '../scheduler/scheduler.service.js';
import { resolveNetworkConfidence } from '../scheduler/shared/scheduler-engine.js';
import { ComputeArtifactTransferService } from '../workloads/artifact-transfer.service.js';
import { ComputeWorkloadOrchestratorService } from '../workloads/workload-orchestrator.service.js';
import { buildPartitionDag } from './dag-engine.js';
import type { PlannedPartitionSpec } from './partition-engine.js';
import { aggregatePartitionResults, resultDigest } from './result-aggregator.js';
import { planWholeWorkload, type NetworkConfidence } from './whole-workload-planner.js';

// Re-export under explicit alias for NestJS injection clarity
export { ComputeAdapterRegistryService as ComputeAdapterRegistryToken };

function hasEmbeddedRunner(image: string): boolean {
  return /^servix\/compute-runner(?:[:@]|$)/.test(image);
}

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
  if (adapterId === 'scientific_processing') return 'associative_numeric';
  if (adapterId === 'image_processing' || adapterId === 'file_processing') return 'file_collection';
  return 'file_collection';
}

@Injectable()
export class ComputeLogicalWorkloadService implements OnModuleInit {
  private readonly log = new Logger('ServixComputePlanner');
  private readonly aggregatingPlans = new Set<string>();
  private readonly lastAutoReplanAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: ConnectIdentityService,
    private readonly poolQuery: GetComputePoolQuery,
    private readonly scheduler: ComputeSchedulerService,
    private readonly networkMonitor: ComputeNetworkMonitorService,
    private readonly profiler: ComputePerformanceProfilerService,
    private readonly orchestrator: ComputeWorkloadOrchestratorService,
    private readonly artifactTransfer: ComputeArtifactTransferService,
    private readonly hostAgent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  onModuleInit() {
    this.orchestrator.registerPlanLifecycleHook((orgId, workloadId) =>
      this.onChildWorkloadUpdate(orgId, workloadId),
    );
    this.orchestrator.registerPeriodicTickHook((orgId) =>
      this.periodicReconcileAndReplan(orgId),
    );
    const forceLoop = process.env.SERVIX_COMPUTE_AUTONOMOUS_LOOP === 'true';
    if (process.env.NODE_ENV !== 'test' || forceLoop) {
      void this.reconcilePlansOnStartup().catch((e) =>
        this.log.warn(`Startup logical plan reconciliation skipped: ${String(e)}`),
      );
    }
  }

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

    const [cfg, pool, identity, peers] = await Promise.all([
      this.scheduler.ensureConfig(orgId),
      this.poolQuery.runForOrg(orgId, { refreshPeers: false }),
      this.identityService.ensureIdentity(orgId),
      this.prisma.connectPeer.findMany({ where: { organizationId: orgId, trustStatus: 'trusted' } }),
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
      ? adapter.estimateExecutionTime(spec, { effectiveCpuMillicores: Math.min(localCpu, input.cpuMillicores), arch: localArch }).estimatedMs
      : Math.max(200, Math.round(totalItems * (input.perItemMs ?? 25)));
    const baselineExecMs = input.perItemMs != null
      ? Math.max(adapterLocalEst, Math.round(totalItems * input.perItemMs))
      : adapterLocalEst;
    const localContentionFactor = localUtilPct >= 50 ? Math.min(4, 100 / Math.max(15, 100 - localUtilPct)) : 1;
    const localExecMs = Math.round(baselineExecMs * localContentionFactor);

    const sharingAllowSplit =
      input.distributionStrategy !== 'local_only' && input.dataLocality !== 'strict_local' &&
      canConsumeRemote(cfg) &&
      cfg.partitioningEnabled &&
      analysis.capabilities.includes('remotely_executable');
    const partitionable = analysis.capabilities.includes('partitionable') && cfg.partitioningEnabled;

    const effPerItemMs = input.perItemMs ?? Math.max(0.1, adapterLocalEst / totalItems);
    const minDurItems = input.minPartitionSize ?? Math.max(1, Math.ceil(cfg.minPartitionDurationMs / effPerItemMs));
    const maxParts = partitionable ? Math.max(1, Math.min(
      input.maxPartitions ?? cfg.maxPartitionsPerWorkload,
      cfg.maxPartitionsPerWorkload,
      Math.floor(totalItems / minDurItems),
    )) : 1;
    const localSlots = cfg.resourceSharingEnabled ? Math.max(1, Math.min(
      localWorkloadLimit(),
      Math.floor(localSpareCpu / input.cpuMillicores),
      Math.floor(localAvailRam / input.memoryBytes),
      maxParts,
    )) : 1;
    const netByInstall = new Map<string, ReturnType<ComputeNetworkMonitorService['getPeerMetrics']>>();
    await Promise.allSettled(
      peers
        .filter((p) => sharingAllowSplit && canConsumeRemote(cfg, p.peerInstallationId) && p.availabilityStatus === 'online')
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
        const cpu = Math.min(input.cpuMillicores, Math.max(500, n.inventory?.cpu.effectiveMillicores ?? 1000));
        const feasible =
          sharingAllowSplit && canConsumeRemote(cfg, n.installationId) &&
          n.connectionState === 'online' &&
          !n.stale &&
          n.contributionEnabled &&
          Boolean(n.capacity?.eligible) &&
          n.enforcementSupported &&
          ['normal', 'recovering', 'throttling'].includes(n.protectionState) &&
          (n.capacity?.eligibleCpuMillicores ?? 0) >= input.cpuMillicores &&
          (n.capacity?.eligibleMemoryBytes ?? 0) >= input.memoryBytes &&
          (n.capacity?.eligibleStorageBytes ?? 0) >= input.storageBytes &&
          n.inventory?.arch === localArch;
        const adapterRemoteEst = adapter && compatible
          ? adapter.estimateExecutionTime(spec, { effectiveCpuMillicores: cpu, arch: n.inventory?.arch ?? localArch }).estimatedMs
          : Math.round(baselineExecMs * (Math.min(localCpu, input.cpuMillicores) / cpu));
        const estRemoteMs = input.perItemMs != null
          ? Math.max(adapterRemoteEst, Math.round(baselineExecMs * (Math.min(localCpu, input.cpuMillicores) / cpu)))
          : adapterRemoteEst;
        return {
          nodeId: n.installationId,
          serverName: n.serverName,
          executionMs: estRemoteMs,
          feasible,
          queueMs: (n.capacity?.activeWorkloadsCount ?? 0) * 150,
          prepMs: 120,
          concurrency: n.capacity ? Math.max(1, Math.min(
            n.capacity.maxConcurrentWorkloads - n.capacity.activeWorkloadsCount,
            Math.floor(n.capacity.eligibleCpuMillicores / input.cpuMillicores),
            Math.floor(n.capacity.eligibleMemoryBytes / input.memoryBytes),
            Math.floor(n.capacity.eligibleStorageBytes / Math.max(1, input.storageBytes)),
            maxParts,
          )) : 1,
          network: {
            confidence,
            freshProbe: net?.measurementSource === 'probe' && (net.sampleAgeMs ?? Infinity) <= 120_000,
            bytesPerSec:
              confidence === 'historical' && net?.throughputBytesPerSec != null
                ? Math.round(net.throughputBytesPerSec * 0.85)
                : (net?.throughputBytesPerSec ?? 0) * (confidence === 'estimated' ? 0.5 : 1),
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
        concurrency: localSlots,
      },
      remotes: remotes.map(({ serverName: _sn, ...rest }) => rest),
      remotelyExecutable: sharingAllowSplit,
      partitionable,
      maxPartitions: maxParts,
      minPartitionSize: minDurItems,
      totalItems,
      inputBytes: transferReq.inputBytes,
      fixedInputArtifact: hasEmbeddedRunner(input.image) ? undefined : { sha256: RUNNER_BUNDLE_SHA256, bytes: RUNNER_BUNDLE_BYTES },
      outputBytes: transferReq.expectedOutputBytes,
      inputArtifacts: transferReq.cacheableDigests.map((sha256) => ({
        sha256,
        bytes: Math.round(transferReq.inputBytes / Math.max(1, transferReq.cacheableDigests.length)),
      })),
      sharedBottleneckFactor: remotes.filter((r) => r.feasible).length > 1 ? 1.25 : 1,
      minImprovementPct: cfg.minEstimatedImprovementPct,
      minAbsoluteSavingMs: cfg.minEstimatedBenefitMs,
    });

    if (compatible && !planResult.chosenPlan && input.verificationMode !== 'local_reference_verification') {
      throw badRequest('NO_FEASIBLE_EXECUTION_PLAN', planResult.reasons.join('; '));
    }
    const chosenPlan: ComputeExecutionPlanKind = planResult.chosenPlan ?? 'local_only';
    const chosenCand = planResult.candidates.find((c) => c.plan === chosenPlan) ?? planResult.candidates[0]!;

    let partitions: PlannedPartitionSpec[] = [];
    const partitionNodes = Object.entries(chosenCand.allocations)
      .filter(([, count]) => count > 0)
      .map(([nodeId, count]) => ({ nodeId, effectiveCpuMillicores: count, capacityShare: 1 }));

    if (compatible && adapter && partitionNodes.length > 0 && partitionable && totalItems >= 2) {
      const singleConcurrency =
        partitionNodes.length === 1
          ? (remotes.find((r) => r.nodeId === partitionNodes[0]!.nodeId)?.concurrency ??
              localSlots)
          : partitionNodes.length;
      const parallelWaves = Math.min(maxParts, Math.max(partitionNodes.length, singleConcurrency));
      const inferredMaxSize =
        !input.maxPartitionSize &&
        cfg.resourceSharingEnabled &&
        partitionNodes.length === 1 &&
        parallelWaves >= 2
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
          perItemMs: effPerItemMs,
          minEstimatedDurationMs: maxParts > 1 && !input.minPartitionSize ? cfg.minPartitionDurationMs : 0,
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

    const confValues = [...new Set(partitions.map(p => p.nodeId))]
      .filter(id => id !== identity.installationId)
      .map(id => planResult.confidenceBreakdown[id] ?? 'unknown');
    const overallConfidence: ComputeNetworkConfidence =
      (['unknown', 'estimated', 'historical', 'measured'] as const).find(c => confValues.includes(c)) ?? 'unknown';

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
      estimatedTransferMs: Math.round(chosenCand.inputTransferMs + chosenCand.outputTransferMs),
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
      estimatedTransferMs: evalRes.estimatedTransferMs,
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

  private async resolveRunnerImage(
    requestedImage: string,
    requestedDigest: string,
  ): Promise<{ image: string; imageDigest: string }> {
    if (!requestedDigest.endsWith('0'.repeat(64))) {
      return { image: requestedImage, imageDigest: requestedDigest };
    }
    for (const candidate of [requestedImage, 'servix/compute-runner:v1', 'node:24-alpine']) {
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
    throw badRequest(
      'IMAGE_DIGEST_REQUIRED',
      `Could not resolve local pinned digest for container image "${requestedImage}". Supply an explicit sha256 imageDigest or preload servix/compute-runner:v1.`,
    );
  }

  /**
   * Persist & execute a logical workload plan: creates durable partitions, DAG stages,
   * dispatches isolated child workloads across authorized destinations, awaits or reconciles
   * verified partial outputs, aggregates & validates final results, and records honest telemetry.
   */
  async submitLogicalWorkload(orgId: string, ownerUserId: string, input: LogicalWorkloadSpecInput): Promise<ComputeWorkloadPlanView> {
    const totalStart = performance.now();
    const evalRes = await this.buildPlanEvaluation(orgId, input);
    if (!evalRes.compatible || !evalRes.adapter) {
      throw badRequest('WORKLOAD_ADAPTER_INCOMPATIBLE', evalRes.reasons.join('; ') || 'No compatible workload adapter found');
    }

    const executionMode =
      input.verificationMode === 'local_reference_verification'
        ? 'local_reference_verification'
        : 'distributed_isolated';

    const resolvedImg =
      executionMode === 'distributed_isolated'
        ? await this.resolveRunnerImage(input.image, input.imageDigest)
        : { image: input.image, imageDigest: input.imageDigest };

    const planId = randomUUID();
    const partitionStrategy = (evalRes.partitions[0]?.strategy ?? 'item') as ComputePartitionStrategyKind;
    const aggStrategy = aggregationStrategyFor(evalRes.adapter.adapterId, input.operation);
    const coldPeers = new Set<string>();
    const transferBytes = evalRes.partitions.map(p => {
      if (executionMode === 'local_reference_verification' || p.nodeId === evalRes.identity.installationId) return 0;
      const runner = !hasEmbeddedRunner(resolvedImg.image) && !coldPeers.has(p.nodeId) ? RUNNER_BUNDLE_BYTES : 0;
      coldPeers.add(p.nodeId);
      return runner + Math.round(((evalRes.transferReq.inputBytes + evalRes.transferReq.expectedOutputBytes) * (p.end - p.start)) / evalRes.totalItems);
    });
    const estTransferBytes = transferBytes.reduce((sum, bytes) => sum + bytes, 0);
    const effectiveSelectedDestinations =
      executionMode === 'local_reference_verification'
        ? [evalRes.identity.installationId]
        : [...new Set(evalRes.partitions.map((p) => p.nodeId))];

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
          logicalSpec: JSON.parse(JSON.stringify({ ...input, image: resolvedImg.image, imageDigest: resolvedImg.imageDigest })),
          chosenPlan: executionMode === 'local_reference_verification' ? 'local_only' : evalRes.chosenPlan,
          executionMode,
          partitionStrategy,
          aggregationStrategy: aggStrategy,
          compatible: evalRes.compatible,
          capabilities: [...evalRes.analysis.capabilities],
          totalItems: evalRes.totalItems,
          partitionCount: evalRes.partitions.length,
          estimatedLocalMs: evalRes.estLocalMs,
          estimatedDistributedMs: evalRes.estDistMs,
          estimatedTransferMs: evalRes.estimatedTransferMs,
          estimatedTransferBytes: BigInt(estTransferBytes),
          estimatedImprovementPct: evalRes.estImpPct,
          predictionConfidence: evalRes.overallConfidence,
          partitioningOverheadMs: evalRes.partitioningOverheadMs,
          state: 'running',
          selectedDestinations: effectiveSelectedDestinations,
          reason:
            executionMode === 'local_reference_verification'
              ? `Explicit local reference verification mode | ${evalRes.reasons.join(' | ')}`
              : evalRes.reasons.join(' | ') || 'Planned cleanly',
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
          assignedInstallationId: executionMode === 'local_reference_verification' ? evalRes.identity.installationId : p.nodeId,
          plannedInstallationId: p.nodeId,
          actualInstallationId: executionMode === 'local_reference_verification' ? evalRes.identity.installationId : null,
          rangeStart: p.start,
          rangeEnd: p.end,
          dependsOn: p.dependsOn,
          state: 'planned',
          claimVersion: 1,
          estimatedDurationMs: Math.max(10, Math.round(((evalRes.estLocalMs ?? 100) * (p.end - p.start)) / evalRes.totalItems)),
          inputBytes: BigInt(Math.round((evalRes.transferReq.inputBytes * (p.end - p.start)) / evalRes.totalItems)),
          estimatedTransferBytes: BigInt(transferBytes[idx]!),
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
      chosenPlan: created.chosenPlan,
      partitionCount: evalRes.partitions.length,
    });

    if (executionMode === 'local_reference_verification') {
      await this.executeReferenceVerification(orgId, created.id, evalRes.partitions, input, evalRes.identity.installationId, totalStart);
      return this.getPlan(orgId, created.id);
    }

    // Spawn durable isolated child ComputeWorkload tasks linked via parentPlanId/partitionId
    const partitionRows = await this.prisma.computeWorkloadPartition.findMany({
      where: { planId: created.id },
      orderBy: { partitionIndex: 'asc' },
    });
    const partIdToWorkloadId = new Map<string, string>();
    const remoteAllowed =
      evalRes.cfg.resourceSharingEnabled &&
      evalRes.cfg.partitioningEnabled &&
      evalRes.chosenPlan !== 'local_only';

    const usesBuiltInRunnerImage = hasEmbeddedRunner(resolvedImg.image);

    for (const pSpec of evalRes.partitions) {
      const pRow = partitionRows.find((r) => r.partitionId === pSpec.partitionId)!;
      const depWorkloadIds = pSpec.dependsOn
        .map((depPid) => partIdToWorkloadId.get(depPid))
        .filter((x): x is string => Boolean(x));

      const payloadBuf = Buffer.from(JSON.stringify(pSpec), 'utf8');
      const payloadSha = resultDigest(payloadBuf);
      const childInputs: Array<{
        relativePath: string;
        sha256: string;
        sizeBytes?: number;
        dataBase64?: string;
        format: 'file' | 'tar';
        transferMode: 'inline' | 'stream' | 'cached';
      }> = [
        {
          relativePath: 'partition.json',
          sha256: payloadSha,
          sizeBytes: payloadBuf.length,
          dataBase64: payloadBuf.toString('base64'),
          format: 'file',
          transferMode: 'inline',
        },
      ];
      if (!usesBuiltInRunnerImage) {
        childInputs.push({
          relativePath: 'runner.mjs',
          sha256: RUNNER_BUNDLE_SHA256,
          sizeBytes: RUNNER_BUNDLE_BYTES,
          dataBase64: RUNNER_BUNDLE_BASE64,
          format: 'file',
          transferMode: 'inline',
        });
      }

      // Include inline binary segment files if media_processing segments include dataBase64 payloads
      const outputDecls: Array<{ relativePath: string; required: boolean; maxBytes: number }> = [
        { relativePath: 'partial.json', required: true, maxBytes: 32 * 1024 * 1024 },
      ];
      if (evalRes.adapter.adapterId === 'media_processing') {
        const segs = ((pSpec.input as { segments?: Array<{ path: string; sha256?: string; dataBase64?: string }> })?.segments ?? []);
        for (const s of segs) {
          if (s.dataBase64 && s.sha256) {
            const segBytes = Buffer.from(s.dataBase64, 'base64').length;
            childInputs.push({
              relativePath: s.path,
              sha256: s.sha256,
              sizeBytes: segBytes,
              dataBase64: s.dataBase64,
              format: 'file',
              transferMode: 'inline',
            });
          }
        }
        for (let idx = pSpec.start; idx < pSpec.end; idx++) {
          outputDecls.push({ relativePath: `segment-${idx}.mkv`, required: true, maxBytes: 256 * 1024 * 1024 });
        }
      }

      const totalChildInputBytes = childInputs.reduce((sum, a) => sum + (a.sizeBytes ?? 0), 0);
      const childStorageBytes = Math.max(input.storageBytes, totalChildInputBytes + 8 * 1024 * 1024);

      const child = await this.orchestrator.submitWorkload(
        orgId,
        ownerUserId,
        {
          idempotencyKey: `plan-${created.id}-${pSpec.partitionId}`,
          name: `${input.name} [${pSpec.partitionId}]`,
          category: input.category,
          runtime: 'docker',
          image: resolvedImg.image,
          imageDigest: resolvedImg.imageDigest,
          command: usesBuiltInRunnerImage ? [evalRes.adapter.adapterId] : ['node', '/workspace/inputs/runner.mjs', evalRes.adapter.adapterId],
          arguments: [],
          env: {
            INPUT_DIR: '/workspace/inputs',
            OUTPUT_DIR: '/workspace/outputs',
          },
          secretNames: [],
          inputArtifacts: childInputs,
          outputDeclarations: outputDecls,
          cpuMillicores: input.cpuMillicores,
          memoryBytes: input.memoryBytes,
          storageBytes: childStorageBytes,
          pidsLimit: 64,
          gpuCount: 0,
          gpuMemoryBytes: 0,
          maxDurationSec: input.maxDurationSec,
          priority: 60,
          capabilities: remoteAllowed
            ? evalRes.analysis.capabilities.filter((c): c is ComputeWorkloadCapability =>
                (COMPUTE_WORKLOAD_CAPABILITIES as readonly string[]).includes(c),
              )
            : [
                'local_only',
                ...evalRes.analysis.capabilities.filter(
                  (c): c is ComputeWorkloadCapability =>
                    c !== 'remotely_executable' &&
                    c !== 'local_only' &&
                    (COMPUTE_WORKLOAD_CAPABILITIES as readonly string[]).includes(c),
                ),
              ],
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
          deferDispatch: true,
        },
      );
      partIdToWorkloadId.set(pSpec.partitionId, child.id);
    }

    // Trigger immediate cooperative dispatch across all newly queued partitions
    void this.orchestrator
      .rebalance(orgId, { trigger: 'overload', refreshPeers: true, maxDispatch: Math.max(16, evalRes.partitions.length) })
      .catch(() => undefined);

    if (input.executeSynchronously || input.waitForCompletion) {
      const waitTimeoutMs = Math.max(45_000, (input.maxDurationSec + 30) * 1000);
      return this.waitForPlanCompletion(orgId, created.id, waitTimeoutMs);
    }

    return this.getPlan(orgId, created.id);
  }

  /**
   * Explicit in-process reference verification path for deterministic unit testing/parity checks.
   * Never records remote execution or synthetic remote performance telemetry.
   */
  private async executeReferenceVerification(
    orgId: string,
    planId: string,
    partitions: PlannedPartitionSpec[],
    input: LogicalWorkloadSpecInput,
    localInstallationId: string,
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

    for (const part of partitions) {
      const pRow = await this.prisma.computeWorkloadPartition.findUniqueOrThrow({
        where: { planId_partitionId: { planId, partitionId: part.partitionId } },
      });
      const attemptId = `ref-${planId.slice(0, 8)}-${part.partitionId}`;
      const execStarted = performance.now();
      const rawPartial = (await executePreparedPartition(adapter.adapterId, part, '/tmp')) as Record<string, unknown> & {
        start: number;
        end: number;
      };
      const execMs = Math.max(1, Math.round(performance.now() - execStarted));
      const partialJson = Buffer.from(JSON.stringify(rawPartial), 'utf8');
      const partialDigest = digestJson(rawPartial);

      await this.prisma.computeWorkloadPartition.update({
        where: { id: pRow.id },
        data: {
          state: 'completed',
          assignedInstallationId: localInstallationId,
          actualInstallationId: localInstallationId,
          executionOrigin: 'local_reference',
          actualDurationMs: execMs,
          actualTransferredBytes: 0n,
          outputBytes: BigInt(partialJson.length),
          partialChecksumSha256: partialDigest,
          partialOutput: JSON.parse(JSON.stringify(rawPartial)),
        },
      });
      await this.prisma.computeTaskGraphStage.updateMany({
        where: { planId, stageId: part.partitionId },
        data: { state: 'completed', completedAt: new Date() },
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

    await this.finalizeAggregatedPlan(orgId, plan, spec, adapter, partialsForAggregate, 0, planStartedPerf, true);
  }

  /** Wait until a durable distributed logical workload plan finishes or reaches timeout. */
  async waitForPlanCompletion(orgId: string, planId: string, timeoutMs = 120_000): Promise<ComputeWorkloadPlanView> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const plan = await this.prisma.computeWorkloadPlan.findFirst({
        where: { id: planId, organizationId: orgId },
        select: { state: true },
      });
      if (!plan) throw notFound('Workload plan');
      if (['completed', 'failed', 'cancelled'].includes(plan.state)) {
        return this.getPlan(orgId, planId);
      }
      // The lifecycle hook and periodic reconciler own recovery, even if the waiter disconnects.
      await new Promise((r) => setTimeout(r, 200));
    }
    return this.getPlan(orgId, planId);
  }

  /** Hook called whenever a child ComputeWorkload transitions to completed, failed, cancelled, or preempted. */
  async onChildWorkloadUpdate(orgId: string, workloadId: string): Promise<void> {
    const wl = await this.prisma.computeWorkload.findFirst({
      where: { id: workloadId, organizationId: orgId, state: { in: ['completed', 'failed', 'cancelled', 'preempted'] } },
      select: {
        id: true, parentPlanId: true, partitionId: true, activeAttemptId: true,
        state: true, outputManifest: true, resultSummary: true, failureReason: true,
        executionInstallationId: true, startedAt: true, completedAt: true,
        imageDigest: true, cpuMillicores: true, memoryBytes: true, prepDurationMs: true,
        bytesTransferred: true, transferDurationMs: true,
        attempts: { orderBy: { attemptNumber: 'desc' }, take: 1,
          select: { id: true, state: true, fenced: true, startedAt: true, endedAt: true } },
      },
    });
    if (!wl || !wl.parentPlanId || !wl.partitionId) return;

    const pRow = await this.prisma.computeWorkloadPartition.findUnique({
      where: { planId_partitionId: { planId: wl.parentPlanId, partitionId: wl.partitionId } },
    });
    if (!pRow || pRow.childWorkloadId !== wl.id || pRow.state !== 'dispatched') return;

    if (wl.state === 'completed') {
      const plan = await this.prisma.computeWorkloadPlan.findUnique({ where: { id: wl.parentPlanId } });
      if (!plan) return;
      const spec = toAdapterInput(plan.logicalSpec as unknown as LogicalWorkloadSpecInput);
      const adapter = this.registry.resolveForWorkload(spec);
      if (!adapter) return;

      // Extract partial.json either from inline summary or artifact transfer store
      const manifest = (Array.isArray(wl.outputManifest) ? wl.outputManifest : []) as Array<{
        relativePath: string;
        sha256: string;
        sizeBytes: number;
      }>;
      const partialMeta = manifest.find((m) => m.relativePath === 'partial.json');
      if (!partialMeta) {
        await this.failPlanFromPartition(orgId, plan.id, pRow.id, pRow.partitionId, 'Child workload exited without required partial.json output');
        return;
      }

      const outputsInline = ((wl.resultSummary as Record<string, unknown> | null)?.outputsInline ?? []) as Array<{
        relativePath: string;
        sha256: string;
        dataBase64?: string;
      }>;
      const inlineMatch = outputsInline.find((o) => o.relativePath === 'partial.json' && o.dataBase64);
      let partialBuf: Buffer;
      try {
        partialBuf = inlineMatch?.dataBase64
          ? Buffer.from(inlineMatch.dataBase64, 'base64')
          : await this.artifactTransfer.fetchOutputArtifactBuffer(orgId, wl.id, partialMeta.sha256, 32 * 1024 * 1024);
      } catch (err) {
        await this.failPlanFromPartition(orgId, plan.id, pRow.id, pRow.partitionId, `Failed to retrieve partial.json: ${err instanceof Error ? err.message : String(err)}`);
        return;
      }

      if (resultDigest(partialBuf) !== partialMeta.sha256) {
        await this.failPlanFromPartition(orgId, plan.id, pRow.id, pRow.partitionId, 'partial.json SHA-256 checksum verification failed');
        return;
      }

      let rawPartial: Record<string, unknown> & { start: number; end: number };
      try {
        const parsedJson = JSON.parse(partialBuf.toString('utf8'));
        const attId = wl.activeAttemptId;
        if (!attId || attId !== wl.attempts[0]?.id || wl.attempts[0].fenced || wl.attempts[0].state !== 'completed') {
          throw new Error('Partition completion does not match the current execution');
        }
        const verifiedPartial = await adapter.collectPartialResults(
          pRow.partitionId,
          attId,
          [{ sha256: partialMeta.sha256, bytes: partialBuf }],
        );
        rawPartial = { ...(verifiedPartial.data as Record<string, unknown>), ...(parsedJson as Record<string, unknown>) } as Record<string, unknown> & {
          start: number;
          end: number;
        };
      } catch (err) {
        await this.failPlanFromPartition(orgId, plan.id, pRow.id, pRow.partitionId, `Invalid partition partial output: ${err instanceof Error ? err.message : String(err)}`);
        return;
      }

      const actualDest = wl.executionInstallationId ?? pRow.assignedInstallationId;
      const isRemote = actualDest !== plan.originInstallationId;
      const att = wl.attempts[0];
      const execMs =
        att?.startedAt && att?.endedAt
          ? Math.max(1, att.endedAt.getTime() - att.startedAt.getTime())
          : wl.startedAt && wl.completedAt
            ? Math.max(1, wl.completedAt.getTime() - wl.startedAt.getTime())
            : 1;
      const transferredBytes = isRemote ? Number(wl.bytesTransferred) : 0;
      const partialDigest = digestJson(rawPartial);

      await this.prisma.computeWorkloadPartition.update({
        where: { id: pRow.id, childWorkloadId: wl.id, claimVersion: pRow.claimVersion, state: 'dispatched' },
        data: {
          state: 'completed',
          producingAttemptId: wl.activeAttemptId,
          producingClaimVersion: pRow.claimVersion,
          assignedInstallationId: actualDest,
          actualInstallationId: actualDest,
          executionOrigin: 'actual_isolated',
          actualDurationMs: execMs,
          actualTransferredBytes: BigInt(transferredBytes),
          outputBytes: BigInt(partialBuf.length),
          partialChecksumSha256: partialDigest,
          partialOutput: JSON.parse(JSON.stringify(rawPartial)),
        },
      });
      await this.prisma.computeTaskGraphStage.updateMany({
        where: { planId: plan.id, stageId: pRow.partitionId },
        data: { state: 'completed', completedAt: new Date() },
      });

      const nodeInv = await this.prisma.computeNodeInventory.findUnique({
        where: { organizationId_installationId: { organizationId: orgId, installationId: actualDest } },
        select: { arch: true },
      });

      await this.profiler.recordSample({
        orgId,
        planId: plan.id,
        workloadId: wl.id,
        installationId: actualDest,
        adapterId: adapter.adapterId,
        operation: plan.operation,
        imageDigest: wl.imageDigest,
        arch: nodeInv?.arch ?? 'x86_64',
        inputBytes: Number(pRow.inputBytes),
        partitionItems: Math.max(1, pRow.rangeEnd - pRow.rangeStart),
        cpuMillicores: wl.cpuMillicores,
        memoryBytes: Number(wl.memoryBytes),
        prepDurationMs: wl.prepDurationMs,
        executionMs: execMs,
        transferMs: isRemote ? wl.transferDurationMs ?? 0 : 0,
        actualTransferredBytes: transferredBytes,
        sampleOrigin: 'actual_isolated',
      });

      await this.reconcilePlanIfReady(orgId, plan.id);
    } else if (['failed', 'cancelled', 'preempted'].includes(wl.state)) {
      await this.failPlanFromPartition(
        orgId,
        wl.parentPlanId,
        pRow.id,
        pRow.partitionId,
        wl.failureReason ?? `Child workload entered ${wl.state}`,
        wl.state === 'cancelled',
      );
    }
  }

  private async failPlanFromPartition(
    orgId: string,
    planId: string,
    partitionRowId: string,
    partitionId: string,
    reason: string,
    cancelled = false,
  ): Promise<void> {
    const terminalState = cancelled ? 'cancelled' : 'failed';
    const plan = await this.prisma.computeWorkloadPlan.findUnique({
      where: { id: planId, organizationId: orgId }, select: { reason: true, createdAt: true },
    });
    if (!plan || !await this.terminatePlan(orgId, planId, terminalState,
      `${plan.reason} | Partition ${partitionId}: ${reason}`, partitionRowId)) return;
    this.bus.emit('compute.plan_completed', {
      orgId,
      actor: currentActor(),
      planId,
      state: terminalState,
      actualDurationMs: Date.now() - plan.createdAt.getTime(),
    });
  }

  private async reconcilePlanIfReady(orgId: string, planId: string): Promise<void> {
    if (this.aggregatingPlans.has(planId)) return;
    this.aggregatingPlans.add(planId);
    try {
      const canAggregate = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT id FROM compute_workload_plan WHERE id = ${planId} FOR UPDATE`;
        const plan = await tx.computeWorkloadPlan.findUnique({
          where: { id: planId },
          include: { partitions: { orderBy: { partitionIndex: 'asc' } } },
        });
        if (!plan || ['completed', 'failed', 'cancelled'].includes(plan.state)) return null;
        if (!plan.partitions.length || !plan.partitions.every((p) => p.state === 'completed' && p.partialOutput != null)) {
          return null;
        }
        await tx.computeWorkloadPlan.update({ where: { id: plan.id }, data: { state: 'aggregating' } });
        return plan;
      });
      if (!canAggregate) return;

      const spec = toAdapterInput(canAggregate.logicalSpec as unknown as LogicalWorkloadSpecInput);
      const adapter = this.registry.resolveForWorkload(spec);
      if (!adapter) {
        await this.prisma.computeWorkloadPlan.update({
          where: { id: canAggregate.id },
          data: { state: 'failed', reason: 'Adapter unavailable during result aggregation', completedAt: new Date() },
        });
        return;
      }

      const partialsForAggregate = canAggregate.partitions.map((p) => ({
        partitionId: p.partitionId,
        attemptId: p.producingAttemptId ?? '',
        claimVersion: p.producingClaimVersion ?? -1,
        idempotencyKey: `${canAggregate.id}:${p.partitionId}:v${p.claimVersion}`,
        data: p.partialOutput as Record<string, unknown> & { start: number; end: number },
        checksumSha256: p.partialChecksumSha256 ?? '',
      }));

      const totalTransferredBytes = canAggregate.partitions.reduce(
        (sum, p) => sum + Number(p.actualTransferredBytes ?? 0),
        0,
      );
      await this.finalizeAggregatedPlan(
        orgId,
        canAggregate,
        spec,
        adapter,
        partialsForAggregate,
        totalTransferredBytes,
        canAggregate.createdAt.getTime(),
        false,
        canAggregate.partitions,
      );
    } finally {
      this.aggregatingPlans.delete(planId);
    }
  }

  private async finalizeAggregatedPlan(
    orgId: string,
    plan: {
      id: string;
      originInstallationId: string;
      aggregationStrategy: string;
      chosenPlan: string;
      selectedDestinations: string[];
      createdAt: Date;
    },
    spec: LogicalWorkloadInput,
    adapter: NonNullable<ReturnType<ComputeAdapterRegistryService['resolveForWorkload']>>,
    partialsForAggregate: Array<{
      partitionId: string;
      attemptId: string;
      claimVersion: number;
      idempotencyKey: string;
      data: Record<string, unknown> & { start: number; end: number };
      checksumSha256: string;
    }>,
    totalTransferredBytes: number,
    startedTimestampOrPerf: number,
    isReferenceMode: boolean,
    partitionRows?: Array<{ actualInstallationId: string | null; assignedInstallationId: string }>,
  ): Promise<void> {
    const aggStarted = performance.now();
    let bundle: Awaited<ReturnType<typeof adapter.aggregateResults>>;
    let verified: Awaited<ReturnType<typeof adapter.verifyResult>>;
    try {
      bundle = await adapter.aggregateResults(
        spec,
        partialsForAggregate.map((p) => ({
          partitionId: p.partitionId,
          attemptId: p.attemptId,
          data: p.data,
          checksumSha256: p.checksumSha256,
        })),
        { verifyChecksums: true },
      );
      verified = await adapter.verifyResult(spec, bundle);
    } catch (err) {
      await this.recordAggregationFailure(orgId, plan.id, err);
      return;
    }
    const aggMs = Math.max(1, Math.round(performance.now() - aggStarted));
    const totalMs = isReferenceMode
      ? Math.max(1, Math.round(performance.now() - startedTimestampOrPerf))
      : Math.max(1, Date.now() - startedTimestampOrPerf);

    const executedRemotely =
      !isReferenceMode &&
      Boolean(
        partitionRows?.some(
          (p) => (p.actualInstallationId ?? p.assignedInstallationId) !== plan.originInstallationId,
        ),
      );
    const actualSelected = partitionRows?.length
      ? [...new Set(partitionRows.map((p) => p.actualInstallationId ?? p.assignedInstallationId))]
      : plan.selectedDestinations;

    const committed = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM compute_workload_plan WHERE id = ${plan.id} FOR UPDATE`;
      const current = await tx.computeWorkloadPlan.findUnique({
        where: { id: plan.id, organizationId: orgId }, include: { partitions: true },
      });
      if (!current || ['completed', 'failed', 'cancelled'].includes(current.state)) return false;
      const children = isReferenceMode ? [] : await tx.computeWorkload.findMany({
        where: { organizationId: orgId, parentPlanId: plan.id },
        select: {
          id: true, state: true, activeAttemptId: true,
          attempts: { orderBy: { attemptNumber: 'desc' }, take: 1, select: { id: true, state: true, fenced: true } },
        },
      });
      const byId = new Map(children.map((child) => [child.id, child]));
      try {
        aggregatePartitionResults({
          strategy: 'custom',
          required: current.partitions.map((row) => {
            const child = row.childWorkloadId ? byId.get(row.childWorkloadId) : undefined;
            const attempt = child?.attempts[0];
            if (row.state !== 'completed' || (!isReferenceMode &&
                (!child || child.state !== 'completed' || !attempt || attempt.fenced || attempt.state !== 'completed' ||
                 child.activeAttemptId !== attempt.id || attempt.id !== row.producingAttemptId))) {
              throw new Error('Partition result is not from an active completed attempt');
            }
            return {
              partitionId: row.partitionId, claimVersion: row.claimVersion,
              activeAttemptId: attempt?.id ?? `ref-${plan.id.slice(0, 8)}-${row.partitionId}`,
            };
          }),
          partials: partialsForAggregate,
          combine: (values) => values,
        });
      } catch (err) {
        return err instanceof Error ? err : new Error('Partition validation failed');
      }
      await tx.computeAggregationAttempt.create({
        data: {
          organizationId: orgId,
          planId: plan.id,
          strategy: plan.aggregationStrategy,
          status: verified.verified ? 'completed' : 'failed',
          verified: verified.verified,
          outputChecksumSha256: verified.checksumSha256,
          aggregationMs: aggMs,
          error: verified.verified ? null : verified.reason,
          resultSummary: JSON.parse(JSON.stringify(bundle.output)),
        },
      });
      await tx.computeTaskGraphStage.updateMany({
        where: { planId: plan.id, stageId: { in: ['aggregate', 'validate'] } },
        data: { state: verified.verified ? 'completed' : 'failed', completedAt: new Date() },
      });
      await tx.computeWorkloadPlan.update({
        where: { id: plan.id },
        data: {
          state: verified.verified ? 'completed' : 'failed',
          actualDurationMs: totalMs,
          ...(executedRemotely ? { measuredDistributedMs: totalMs } : { measuredLocalBaselineMs: totalMs }),
          selectedDestinations: actualSelected,
          totalTransferredBytes: BigInt(totalTransferredBytes),
          aggregationOverheadMs: aggMs,
          outputChecksumSha256: verified.checksumSha256,
          outputSummary: JSON.parse(JSON.stringify(bundle.output)),
          completedAt: new Date(),
        },
      });

      return true;
    });
    if (committed instanceof Error) {
      await this.recordAggregationFailure(orgId, plan.id, committed);
      return;
    }
    if (!committed) return;

    this.bus.emit('compute.plan_completed', {
      orgId,
      actor: currentActor(),
      planId: plan.id,
      state: verified.verified ? 'completed' : 'failed',
      actualDurationMs: totalMs,
    });
  }

  private async recordAggregationFailure(orgId: string, planId: string, error: unknown) {
    const completedAt = new Date();
    const reason = `Result verification failed: ${String(error).slice(0, 500)}`;
    const failed = await this.prisma.$transaction(async (tx) => {
      const result = await tx.computeWorkloadPlan.updateMany({
        where: { id: planId, organizationId: orgId, state: { notIn: ['completed', 'failed', 'cancelled'] } },
        data: { state: 'failed', reason, completedAt },
      });
      if (!result.count) return false;
      await tx.computeTaskGraphStage.updateMany({
        where: { planId, stageId: { in: ['aggregate', 'validate'] } }, data: { state: 'failed', completedAt },
      });
      return true;
    });
    if (failed) this.bus.emit('compute.plan_completed', { orgId, actor: currentActor(), planId, state: 'failed', actualDurationMs: null });
  }

  /** Reconcile in-progress plans on API startup and periodic autonomous tick + replan pending partitions. */
  async reconcilePlansOnStartup(): Promise<void> {
    const identity = await this.identityService.getHostIdentity();
    if (!identity) return;
    await this.periodicReconcileAndReplan(identity.organizationId);
  }

  private lastRecoveryPlanId: string | undefined;

  async periodicReconcileAndReplan(orgId: string): Promise<void> {
    for (const [id, timestamp] of this.lastAutoReplanAt) {
      if (Date.now() - timestamp >= 5_000) this.lastAutoReplanAt.delete(id);
    }
    const activePlans = await this.prisma.computeWorkloadPlan.findMany({
      where: { organizationId: orgId, state: { in: ['planned', 'running', 'aggregating'] }, executionMode: 'distributed_isolated',
        ...(this.lastRecoveryPlanId ? { id: { gt: this.lastRecoveryPlanId } } : {}) },
      select: { id: true, updatedAt: true, partitions: { select: { id: true, state: true, childWorkloadId: true } } },
      orderBy: { id: 'asc' }, take: 20,
    });
    this.lastRecoveryPlanId = activePlans.length === 20 ? activePlans.at(-1)!.id : undefined;
    const ids = activePlans.flatMap(plan => plan.partitions.flatMap(p =>
      p.state === 'dispatched' && p.childWorkloadId ? [p.childWorkloadId] : []));
    const children = ids.length ? await this.prisma.computeWorkload.findMany({
      where: { organizationId: orgId, id: { in: ids }, state: { in: ['queued', 'completed', 'failed', 'cancelled', 'preempted'] } },
      select: { id: true, state: true },
    }) : [];
    const states = new Map(children.map(child => [child.id, child.state]));
    const staleBefore = new Date(Date.now() - 5 * 60_000);
    for (const plan of activePlans) {
      const missing = plan.partitions.find(p => p.state === 'planned' && !p.childWorkloadId);
      if (missing && plan.updatedAt < staleBefore) {
        await this.terminatePlan(orgId, plan.id, 'failed', 'Partition submission interrupted', missing.id, staleBefore);
        continue;
      }
      let pending = false;
      for (const p of plan.partitions) {
        const state = p.childWorkloadId && states.get(p.childWorkloadId);
        if (state === 'queued') pending = true;
        else if (state && p.childWorkloadId) {
          await this.onChildWorkloadUpdate(orgId, p.childWorkloadId).catch(() => undefined);
        }
      }
      if (plan.partitions.every(p => p.state === 'completed')) {
        await this.reconcilePlanIfReady(orgId, plan.id).catch(() => undefined);
      }
      if (!pending) continue;
      const last = this.lastAutoReplanAt.get(plan.id) ?? 0;
      if (Date.now() - last >= 5_000) {
        this.lastAutoReplanAt.set(plan.id, Date.now());
        await this.replanPendingPartitions(orgId, plan.id).catch(() => undefined);
      }
    }
  }

  private async terminatePlan(
    orgId: string, planId: string, state: 'cancelled' | 'failed', reason: string, failedRowId?: string,
    staleBefore?: Date,
  ): Promise<boolean> {
    const completedAt = new Date();
    const children = await this.prisma.$transaction(async tx => {
      const changed = await tx.computeWorkloadPlan.updateMany({
        where: {
          id: planId, organizationId: orgId, state: { in: ['planned', 'running', 'aggregating'] },
          ...(staleBefore && { updatedAt: { lt: staleBefore } }),
          ...(failedRowId && { partitions: { some: { id: failedRowId, state: { in: ['planned', 'dispatched'] } } } }),
        },
        data: { state, reason, completedAt },
      });
      if (!changed.count) return null;
      // Child publication also takes the parent lock. Persist all cancellation
      // intents here so a crash after commit cannot leave siblings runnable.
      const active = await tx.$queryRaw<Array<{ id: string }>>`
        UPDATE compute_workload
        SET state = CASE WHEN "activeAttemptId" IS NULL THEN 'cancelled' ELSE 'cancel_requested' END,
            "failureReason" = ${reason}, "updatedAt" = ${completedAt},
            "completedAt" = CASE WHEN "activeAttemptId" IS NULL THEN ${completedAt}::timestamp ELSE NULL END
        WHERE "organizationId" = ${orgId} AND "parentPlanId" = ${planId}
          AND state NOT IN ('completed', 'failed', 'cancelled', 'cancel_requested', 'preempted')
        RETURNING id`;
      if (failedRowId) {
        await tx.computeWorkloadPartition.update({
          where: { id: failedRowId, state: { in: ['planned', 'dispatched'] } },
          data: { state, failureReason: reason, failureCount: { increment: 1 } },
        });
      }
      await tx.computeWorkloadPartition.updateMany({
        where: { planId, state: { in: ['planned', 'dispatched'] } },
        data: { state: 'cancelled', failureReason: reason },
      });
      await tx.computeTaskGraphStage.updateMany({
        where: { planId, state: { in: ['pending', 'ready', 'running'] } }, data: { state: 'failed', completedAt },
      });
      return active;
    });
    if (!children) return false;
    for (const child of children) {
      this.bus.emit('compute.workload_cancelled', { orgId, actor: currentActor(), workloadId: child.id, reason });
    }
    return true;
  }

  async cancelPlan(orgId: string, planId: string): Promise<ComputeWorkloadPlanView> {
    const plan = await this.prisma.computeWorkloadPlan.findFirst({
      where: { id: planId, organizationId: orgId }, select: { reason: true },
    });
    if (!plan) throw notFound('Workload plan');
    await this.terminatePlan(orgId, planId, 'cancelled', `${plan.reason} | Cancelled by administrator`);
    return this.getPlan(orgId, planId);
  }

  /** Re-evaluate pending unstarted partitions when network/node conditions change mid-plan. */
  async replanPendingPartitions(orgId: string, planId: string): Promise<{ reassignedCount: number; reason: string }> {
    const plan = await this.prisma.computeWorkloadPlan.findFirst({
      where: { id: planId, organizationId: orgId },
      include: { partitions: true },
    });
    if (!plan) throw notFound('Workload plan');

    const childIds = plan.partitions.map((p) => p.childWorkloadId).filter((x): x is string => Boolean(x));
    const queuedChildren = childIds.length
      ? await this.prisma.computeWorkload.findMany({
          where: { id: { in: childIds }, state: 'queued' },
          select: { id: true, executionInstallationId: true },
        })
      : [];
    const queuedChildSet = new Set(queuedChildren.map((c) => c.id));
    const pending = plan.partitions.filter(
      (p) => p.state === 'planned' || (p.state === 'dispatched' && p.childWorkloadId && queuedChildSet.has(p.childWorkloadId)),
    );
    if (!pending.length) return { reassignedCount: 0, reason: 'No pending unstarted partitions' };

    const evalRes = await this.buildPlanEvaluation(orgId, plan.logicalSpec as unknown as LogicalWorkloadSpecInput);
    // Keep the costed mix, matching existing ranges to their new plan by maximum overlap.
    let reassignedCount = 0;
    for (const part of pending) {
      let newOwner = plan.originInstallationId;
      let bestOverlap = 0;
      for (const candidate of evalRes.partitions) {
        const overlap = Math.min(part.rangeEnd, candidate.end) - Math.max(part.rangeStart, candidate.start);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          newOwner = candidate.nodeId;
        }
      }
      if (newOwner === part.assignedInstallationId) continue;
      const changed = await this.prisma.$transaction(async (tx) => {
        if (part.childWorkloadId) {
          const moved = await tx.computeWorkload.updateMany({
            where: { id: part.childWorkloadId, state: 'queued', activeAttemptId: null,
              ...(newOwner !== plan.originInstallationId ? { dataLocality: { not: 'strict_local' } } : {}) },
            data: { executionInstallationId: newOwner },
          });
          if (!moved.count) return false;
        }
        await tx.computeWorkloadPartition.update({
          where: { id: part.id, claimVersion: part.claimVersion, state: part.state },
          data: { assignedInstallationId: newOwner, claimVersion: { increment: 1 } },
        });
        return true;
      });
      if (changed) reassignedCount++;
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

    const localMeasured = plans.filter((p) => p.state === 'completed' && p.measuredLocalBaselineMs != null);
    const distMeasured = plans.filter((p) => p.state === 'completed' && p.measuredDistributedMs != null);
    const transfer = distMeasured.length ? await this.prisma.computeWorkload.aggregate({
      where: {
        organizationId: orgId,
        parentPlanId: { in: distMeasured.map((p) => p.id) },
        state: 'completed',
        executionInstallationId: { not: cfg.installationId },
      },
      _avg: { transferDurationMs: true },
    }) : null;
    const avg = (nums: number[]) => (nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : null);

    return {
      generatedAt: new Date().toISOString(),
      resourceSharingEnabled: cfg.resourceSharingEnabled,
      measuredLocalPlansCount: localMeasured.length,
      measuredDistributedPlansCount: distMeasured.length,
      retainedLocalInefficientCount: decisions.length,
      totalTransferredBytes: plans.reduce((s, p) => s + p.totalTransferredBytes, 0),
      avgMeasuredLocalMs: avg(localMeasured.map((p) => p.measuredLocalBaselineMs!)),
      avgEstimatedLocalBaselineMs: avg(distMeasured.map((p) => p.estimatedLocalMs).filter((x): x is number => x != null)),
      avgMeasuredDistributedMs: avg(distMeasured.map((p) => p.measuredDistributedMs!)),
      avgTransferMs: transfer?._avg.transferDurationMs ?? null,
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
      executionMode?: string;
      partitionStrategy: string;
      aggregationStrategy: string;
      compatible: boolean;
      capabilities: string[];
      totalItems: number;
      partitionCount: number;
      estimatedLocalMs: number | null;
      estimatedDistributedMs: number | null;
      estimatedTransferMs: number;
      estimatedTransferBytes?: bigint;
      measuredLocalBaselineMs?: number | null;
      measuredDistributedMs?: number | null;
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
        plannedInstallationId?: string | null;
        actualInstallationId?: string | null;
        rangeStart: number;
        rangeEnd: number;
        dependsOn: string[];
        childWorkloadId: string | null;
        state: string;
        claimVersion: number;
        estimatedDurationMs: number;
        actualDurationMs: number | null;
        inputBytes: bigint;
        estimatedTransferBytes?: bigint;
        actualTransferredBytes?: bigint;
        executionOrigin?: string | null;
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
      // The stored execution mode selects the runner, not where it actually ran.
      executionMode: r.executionMode === 'local_reference_verification' ? 'local_reference_verification'
        : r.measuredDistributedMs != null ? 'distributed_isolated'
        : r.measuredLocalBaselineMs != null || r.chosenPlan === 'local_only' ? 'local_isolated'
        : undefined,
      partitionStrategy: r.partitionStrategy as ComputePartitionStrategyKind,
      aggregationStrategy: r.aggregationStrategy as ComputeAggregationStrategyKind,
      compatible: r.compatible,
      capabilities: r.capabilities,
      totalItems: r.totalItems,
      partitionCount: r.partitionCount,
      estimatedLocalMs: r.estimatedLocalMs,
      estimatedDistributedMs: r.estimatedDistributedMs,
      estimatedTransferMs: r.estimatedTransferMs,
      estimatedTransferBytes: Number(r.estimatedTransferBytes ?? 0n),
      measuredLocalBaselineMs: r.measuredLocalBaselineMs ?? null,
      measuredDistributedMs: r.measuredDistributedMs ?? null,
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
        plannedInstallationId: p.plannedInstallationId ?? p.assignedInstallationId,
        actualInstallationId: p.actualInstallationId ?? null,
        assignedServerName: nameMap.get(p.actualInstallationId ?? p.assignedInstallationId) ?? null,
        rangeStart: p.rangeStart,
        rangeEnd: p.rangeEnd,
        dependsOn: p.dependsOn,
        childWorkloadId: p.childWorkloadId,
        state: p.state,
        claimVersion: p.claimVersion,
        estimatedDurationMs: p.estimatedDurationMs,
        actualDurationMs: p.actualDurationMs,
        inputBytes: Number(p.inputBytes),
        estimatedTransferBytes: Number(p.estimatedTransferBytes ?? 0n),
        actualTransferredBytes: Number(p.actualTransferredBytes ?? 0n),
        executionOrigin: (p.executionOrigin as 'actual_isolated' | 'local_reference' | null) ?? null,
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
