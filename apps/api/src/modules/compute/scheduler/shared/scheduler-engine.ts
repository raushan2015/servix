// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeNetworkConfidence,
  ComputeNodeSummary,
  ComputeOverloadDimension,
  ComputeOverloadState,
  ComputePeerConnectionClass,
  ComputePeerNetworkMetricsView,
  ComputeSchedulingCandidateView,
  ComputeSchedulingMode,
} from '@servix/types';

export interface OverloadTelemetryInput {
  cpuUtilizationPct: number | null;
  cpuPressureAvg10: number | null;
  runnableTasks?: number | null;
  logicalProcessors?: number | null;
  availableMemoryBytes: number | null;
  memoryPressureAvg10: number | null;
  swapUsedPct?: number | null;
  ioPressureAvg10: number | null;
  diskAwaitMs?: number | null;
  storageLowestFreePct?: number | null;
  networkUtilizationPct?: number | null;
  unhealthyServices?: string[];
  queuedCount: number;
  runningCount: number;
  oldestQueueWaitSec: number;
  activeRemoteOutCount: number;
  activeRemoteInCount: number;
}

export interface OverloadConfigThresholds {
  resourceSharingEnabled?: boolean;
  mode: ComputeSchedulingMode;
  consumptionEnabled: boolean;
  assistanceEnabled: boolean;
  cpuOverloadThresholdPct: number;
  memoryOverloadThresholdMb: number;
  cpuPsiOverloadThreshold: number;
  memoryPsiOverloadThreshold?: number;
  ioPsiOverloadThreshold?: number;
  networkUtilizationThresholdPct?: number;
  diskLatencyThresholdMs?: number;
  minStorageFreePct?: number;
  queueBacklogThreshold: number;
  queueWaitThresholdSec: number;
  sustainedSampleCount: number;
  recoveryHysteresisSec: number;
}

export interface OverloadEvaluationResult {
  nextState: ComputeOverloadState;
  reasons: string[];
  dimensions: ComputeOverloadDimension[];
  sustainedHits: number;
  overloaded: boolean;
}

/**
 * Multi-resource, hysteresis-driven autonomous local overload evaluator.
 * Evaluates CPU, runnable backlog, memory, swap, PSI CPU/Mem/IO, disk latency,
 * storage space, network saturation, queue wait/backlog, and critical services.
 */
export function evaluateOverloadState(opts: {
  telemetry: OverloadTelemetryInput;
  config: OverloadConfigThresholds;
  previousState: ComputeOverloadState;
  previousHits: number;
  overloadSince: Date | null;
  now?: Date;
}): OverloadEvaluationResult {
  const { telemetry, config, previousState, previousHits, overloadSince } = opts;
  const now = opts.now ?? new Date();
  const reasons: string[] = [];
  const dimensions = new Set<ComputeOverloadDimension>();

  if (telemetry.cpuUtilizationPct != null && telemetry.cpuUtilizationPct >= config.cpuOverloadThresholdPct) {
    reasons.push(`CPU utilization ${telemetry.cpuUtilizationPct.toFixed(1)}% >= ${config.cpuOverloadThresholdPct}%`);
    dimensions.add('cpu');
  }
  if (telemetry.cpuPressureAvg10 != null && telemetry.cpuPressureAvg10 >= config.cpuPsiOverloadThreshold) {
    reasons.push(`CPU PSI avg10 ${telemetry.cpuPressureAvg10.toFixed(1)}% >= ${config.cpuPsiOverloadThreshold}%`);
    dimensions.add('cpu');
  }
  if (
    telemetry.runnableTasks != null &&
    telemetry.logicalProcessors != null &&
    telemetry.logicalProcessors > 0 &&
    telemetry.runnableTasks >= telemetry.logicalProcessors * 2 + 1
  ) {
    reasons.push(`Runnable tasks ${telemetry.runnableTasks} >= ${telemetry.logicalProcessors * 2 + 1} (2x cores)`);
    dimensions.add('cpu');
  }

  const minMemBytes = config.memoryOverloadThresholdMb * 1024 * 1024;
  if (telemetry.availableMemoryBytes != null && telemetry.availableMemoryBytes < minMemBytes) {
    reasons.push(
      `Available RAM ${Math.round(telemetry.availableMemoryBytes / 1048576)} MiB < ${config.memoryOverloadThresholdMb} MiB`,
    );
    dimensions.add('memory');
  }
  const memPsiLimit = config.memoryPsiOverloadThreshold ?? 15;
  if (telemetry.memoryPressureAvg10 != null && telemetry.memoryPressureAvg10 >= memPsiLimit) {
    reasons.push(`Memory PSI avg10 ${telemetry.memoryPressureAvg10.toFixed(1)}% >= ${memPsiLimit}%`);
    dimensions.add('memory');
  }
  if (telemetry.swapUsedPct != null && telemetry.swapUsedPct >= 75) {
    reasons.push(`Swap utilization ${telemetry.swapUsedPct.toFixed(1)}% >= 75%`);
    dimensions.add('memory');
  }

  const ioPsiLimit = config.ioPsiOverloadThreshold ?? 25;
  if (telemetry.ioPressureAvg10 != null && telemetry.ioPressureAvg10 >= ioPsiLimit) {
    reasons.push(`Disk I/O PSI avg10 ${telemetry.ioPressureAvg10.toFixed(1)}% >= ${ioPsiLimit}%`);
    dimensions.add('io');
  }
  const awaitLimit = config.diskLatencyThresholdMs ?? 50;
  if (telemetry.diskAwaitMs != null && telemetry.diskAwaitMs >= awaitLimit) {
    reasons.push(`Disk I/O latency ${telemetry.diskAwaitMs.toFixed(1)} ms >= ${awaitLimit} ms`);
    dimensions.add('io');
  }

  const minFreeStoragePct = config.minStorageFreePct ?? 10;
  if (telemetry.storageLowestFreePct != null && telemetry.storageLowestFreePct < minFreeStoragePct) {
    reasons.push(`Approved storage free ${telemetry.storageLowestFreePct.toFixed(1)}% < ${minFreeStoragePct}%`);
    dimensions.add('storage');
  }

  const netLimit = config.networkUtilizationThresholdPct ?? 85;
  if (telemetry.networkUtilizationPct != null && telemetry.networkUtilizationPct >= netLimit) {
    reasons.push(`Network interface utilization ${telemetry.networkUtilizationPct.toFixed(1)}% >= ${netLimit}%`);
    dimensions.add('network');
  }

  if (telemetry.unhealthyServices && telemetry.unhealthyServices.length > 0) {
    reasons.push(`Critical service(s) unhealthy: ${telemetry.unhealthyServices.join(', ')}`);
    dimensions.add('service_health');
  }

  if (telemetry.queuedCount >= config.queueBacklogThreshold) {
    reasons.push(`Pending queue depth ${telemetry.queuedCount} >= ${config.queueBacklogThreshold}`);
    dimensions.add('queue');
  }
  if (telemetry.oldestQueueWaitSec >= config.queueWaitThresholdSec) {
    reasons.push(`Oldest queued task waiting ${telemetry.oldestQueueWaitSec}s >= ${config.queueWaitThresholdSec}s`);
    dimensions.add('queue');
  }

  const overloadedRaw = reasons.length > 0;
  const sustainedHits = overloadedRaw ? Math.min(config.sustainedSampleCount + 5, previousHits + 1) : 0;
  const sustained = overloadedRaw && sustainedHits >= config.sustainedSampleCount;

  if (telemetry.activeRemoteInCount > 0 && !sustained) {
    return {
      nextState: 'receiving_assistance',
      reasons,
      dimensions: [...dimensions],
      sustainedHits,
      overloaded: false,
    };
  }

  if (sustained) {
    const requesting =
      config.resourceSharingEnabled === true &&
      config.consumptionEnabled &&
      config.assistanceEnabled &&
      config.mode !== 'disabled' &&
      config.mode !== 'manual' &&
      telemetry.activeRemoteOutCount > 0;
    return {
      nextState: requesting ? 'requesting_assistance' : 'overloaded',
      reasons,
      dimensions: [...dimensions],
      sustainedHits,
      overloaded: true,
    };
  }

  if (overloadedRaw) {
    return {
      nextState: 'elevated_demand',
      reasons,
      dimensions: [...dimensions],
      sustainedHits,
      overloaded: false,
    };
  }

  if (
    previousState === 'overloaded' ||
    previousState === 'requesting_assistance' ||
    previousState === 'recovering'
  ) {
    const recoveryAgeSec = overloadSince ? (now.getTime() - overloadSince.getTime()) / 1000 : config.recoveryHysteresisSec;
    if (recoveryAgeSec < config.recoveryHysteresisSec) {
      return {
        nextState: 'recovering',
        reasons: [],
        dimensions: [],
        sustainedHits: 0,
        overloaded: false,
      };
    }
  }

  return { nextState: 'normal', reasons: [], dimensions: [], sustainedHits: 0, overloaded: false };
}

export interface WorkloadSchedulingRequest {
  cpuMillicores: number;
  memoryBytes: number;
  storageBytes: number;
  gpuCount?: number;
  gpuMemoryBytes?: number;
  gpuVendor?: string | null;
  runtime: string;
  requiredArch: string | null;
  maxDurationSec: number;
  priority: number;
  inputBytes: number;
  expectedOutputBytes?: number;
  capabilities: string[];
  distributionStrategy: string;
  dataLocality?: string;
  allowedDestinations: string[];
  targetInstallationId?: string | null;
  hopCount: number;
  overloadDimensions?: ComputeOverloadDimension[];
  queuedBehindCount?: number;
  historicalLocalDurationMs?: number | null;
  trigger?: 'submission' | 'overload' | 'work_steal' | 'retry' | 'manual' | 'partition' | 'plan';
}

export interface CandidateScoringInput {
  node: ComputeNodeSummary;
  resourceSharingEnabled?: boolean;
  automaticSchedulingEnabled?: boolean;
  mode: ComputeSchedulingMode;
  consumptionEnabled: boolean;
  allowedProviders: string[];
  localOverloaded: boolean;
  minEstimatedBenefitMs: number;
  minEstimatedImprovementPct?: number;
  assumedBandwidthBytesPerSec?: number;
  requireVerifiedNetworkConfidence?: boolean;
  peerFailurePenalty?: number;
  networkMetrics?: ComputePeerNetworkMetricsView | null;
  cachedInputBytes?: number;
  imageCachedOnPeer?: boolean | null;
  peerAllowsImagePull?: boolean;
  historicalPeerDurationMs?: number | null;
}

function defaultClassBandwidth(connClass: ComputePeerConnectionClass): number {
  switch (connClass) {
    case 'loopback':
      return 100 * 1024 * 1024;
    case 'lan':
      return 50 * 1024 * 1024;
    case 'vpn':
      return 12 * 1024 * 1024;
    case 'internet':
      return 3 * 1024 * 1024;
    default:
      return 5 * 1024 * 1024;
  }
}

export function resolveNetworkConfidence(
  net: ComputePeerNetworkMetricsView | null | undefined,
  assumedBandwidthBytesPerSec?: number,
): ComputeNetworkConfidence {
  if (!net) return assumedBandwidthBytesPerSec != null ? 'estimated' : 'unknown';
  if (net.networkConfidence) return net.networkConfidence;
  if (net.throughputBytesPerSec != null && net.measurementSource === 'measured') return 'measured';
  if (net.throughputBytesPerSec != null && net.measurementSource === 'probe') return 'estimated';
  if (net.rttMs != null || assumedBandwidthBytesPerSec != null) return 'estimated';
  return 'unknown';
}

/**
 * Network-aware, resource-aware multi-factor candidate scoring.
 * Compares estimated local completion time vs estimated end-to-end remote completion time,
 * respects the master Resource Sharing switch, avoids offloading when transfer costs exceed
 * benefit, and records transparent rejection/selection reasons.
 */
export function scoreCandidateNodes(
  req: WorkloadSchedulingRequest,
  candidates: CandidateScoringInput[],
): { selected: ComputeSchedulingCandidateView | null; all: ComputeSchedulingCandidateView[]; summaryReason: string } {
  const scored: ComputeSchedulingCandidateView[] = [];
  const localCandidate = candidates.find((c) => c.node.isLocal);
  const localInv = localCandidate?.node.inventory ?? null;
  const localCpuUtil = localInv?.cpu.utilizationPct;
  const localPsiCpu = localInv?.cpu.psiSomeAvg10;
  const localAvailableCores = localInv
    ? Math.max(250, Math.round(localInv.cpu.effectiveMillicores * Math.max(0.05, 1 - (localCpuUtil ?? 50) / 100)))
    : Math.max(250, req.cpuMillicores);
  const localSlowdownFactor =
    localCpuUtil != null && localCpuUtil >= 75
      ? 1 + ((localCpuUtil - 70) / 100) * 3 + ((localPsiCpu ?? 0) / 25)
      : 1 + ((localPsiCpu ?? 0) / 50);

  const baselineComputeMs =
    req.historicalLocalDurationMs ?? Math.max(800, Math.round(Math.min(req.maxDurationSec, 30) * 200));
  const localQueueWaitMs = localCandidate?.localOverloaded
    ? Math.max(400, (req.queuedBehindCount ?? 1) * 1200 + Math.round(((localCpuUtil ?? 80) / 20) * 1000))
    : Math.max(0, (req.queuedBehindCount ?? 0) * 300);
  const estimatedLocalCompletionMs =
    localCandidate?.node.capacity?.activeWorkloadsCount != null && localCandidate.localOverloaded
      ? localQueueWaitMs + Math.round(baselineComputeMs * localSlowdownFactor * Math.max(1, req.cpuMillicores / localAvailableCores))
      : localQueueWaitMs + Math.round(baselineComputeMs * localSlowdownFactor);

  for (const item of candidates) {
    const { node } = item;
    const net = item.networkMetrics ?? null;
    const connClass: ComputePeerConnectionClass = node.isLocal ? 'loopback' : (net?.connectionClass ?? 'unknown');
    const networkConfidence: ComputeNetworkConfidence = node.isLocal
      ? 'measured'
      : resolveNetworkConfidence(net, item.assumedBandwidthBytesPerSec);
    const uncachedInputBytes = Math.max(0, req.inputBytes - (item.cachedInputBytes ?? 0));
    const expectedOutputBytes = req.expectedOutputBytes ?? Math.min(64 * 1024, Math.max(1024, Math.round(req.storageBytes * 0.05)));
    const verifiedBps =
      networkConfidence === 'measured' && net?.throughputBytesPerSec != null
        ? net.throughputBytesPerSec
        : networkConfidence === 'historical' && net?.throughputBytesPerSec != null
          ? Math.round(net.throughputBytesPerSec * 0.85)
          : null;
    // Permit a recent bounded probe for small jobs only, priced at half the observed RPC rate.
    const smallProbe = net?.measurementSource === 'probe' && networkConfidence === 'estimated' &&
      (net.sampleAgeMs ?? Infinity) <= 120_000 && (net.throughputBytesPerSec ?? 0) > 0 &&
      uncachedInputBytes + expectedOutputBytes <= 64 * 1024;
    const bw = Math.max(
      8_192,
      verifiedBps ?? (smallProbe ? net!.throughputBytesPerSec! / 2 : null) ?? item.assumedBandwidthBytesPerSec ?? defaultClassBandwidth(connClass),
    );
    const baseRtt = node.isLocal ? 0 : (net?.rttMs ?? 25);
    const rttMs = node.isLocal ? 0 : networkConfidence === 'historical' ? baseRtt + 10 : baseRtt;
    const inputTransferMs = node.isLocal || uncachedInputBytes === 0 ? 0 : Math.round((uncachedInputBytes / bw) * 1000) + rttMs;
    const outputTransferMs = node.isLocal ? 0 : Math.round((expectedOutputBytes / bw) * 1000) + rttMs;

    const base: Omit<ComputeSchedulingCandidateView, 'eligible' | 'score' | 'rejectionReason'> = {
      installationId: node.installationId,
      serverName: node.serverName,
      isLocal: node.isLocal,
      estimatedQueueWaitMs: 0,
      estimatedTransferMs: inputTransferMs + outputTransferMs,
      estimatedLocalCompletionMs,
      estimatedBenefitMs: 0,
      estimatedImprovementPct: 0,
      networkClass: connClass,
      networkConfidence,
      networkSampleAgeMs: node.isLocal ? 0 : (net?.sampleAgeMs ?? null),
      measuredRttMs: net?.rttMs ?? null,
      measuredThroughputBps: verifiedBps,
      cachedDependenciesUsed: (item.cachedInputBytes ?? 0) > 0 || item.imageCachedOnPeer === true,
      telemetryMeasured: Boolean(node.inventory?.telemetryComplete && (node.isLocal || networkConfidence === 'measured' || networkConfidence === 'historical')),
    };

    const reject = (reason: string) => {
      scored.push({ ...base, eligible: false, score: -1, rejectionReason: reason });
    };

    const isExplicitManualPlacement = req.trigger === 'manual' && Boolean(req.targetInstallationId);
    if (req.targetInstallationId && node.installationId !== req.targetInstallationId) {
      reject('Target server pinned to a different installation');
      continue;
    }
    if (req.allowedDestinations.length > 0 && !req.allowedDestinations.includes(node.installationId)) {
      reject('Not in workload allowedDestinations list');
      continue;
    }

    if ((req.gpuCount ?? 0) > 0 || (req.gpuMemoryBytes ?? 0) > 0) {
      reject('GPU workload execution is unsupported in this release (hardware runtime attachment & VRAM isolation unvalidated)');
      continue;
    }

    if (!node.isLocal) {
      if (item.resourceSharingEnabled !== true) {
        reject('Resource sharing master switch is disabled');
        continue;
      }
      if (req.hopCount >= 1) {
        reject('Anti-loop policy blocks forwarding incoming peer workloads');
        continue;
      }
      if (
        req.capabilities.includes('local_only') ||
        req.distributionStrategy === 'local_only' ||
        !req.capabilities.includes('remotely_executable') ||
        req.dataLocality === 'strict_local'
      ) {
        reject('Workload is restricted to local execution');
        continue;
      }
      if (item.mode === 'disabled') {
        reject('Scheduling mode is disabled');
        continue;
      }
      if ((item.automaticSchedulingEnabled === false || item.mode === 'manual') && !isExplicitManualPlacement) {
        reject('Automatic scheduling control is disabled');
        continue;
      }
      if (!item.consumptionEnabled) {
        reject('Remote resource consumption is disabled on origin');
        continue;
      }
      if (item.mode === 'automatic_assistance' && !item.localOverloaded && !req.targetInstallationId) {
        reject('Local node is not overloaded under automatic_assistance mode');
        continue;
      }
      if (item.mode === 'local_preferred' && !item.localOverloaded && !req.targetInstallationId) {
        reject('Local execution preferred while local capacity is adequate');
        continue;
      }
      if (item.allowedProviders.length > 0 && !item.allowedProviders.includes(node.installationId)) {
        reject('Provider is not allowlisted in scheduler allowedProviders');
        continue;
      }
      if (node.connectionState !== 'online' || node.stale) {
        reject(`Node connection state is "${node.connectionState}"${node.stale ? ' (stale)' : ''}`);
        continue;
      }
      if (!node.contributionEnabled) {
        reject('Peer resource contribution is disabled');
        continue;
      }
      if (!['normal', 'recovering', 'throttling'].includes(node.protectionState)) {
        reject(`Peer protection state is "${node.protectionState}"`);
        continue;
      }
      if (!node.enforcementSupported) {
        reject('Peer OS cgroup enforcement is unverified');
        continue;
      }
      if (req.overloadDimensions?.includes('network') && uncachedInputBytes > 256 * 1024) {
        reject('Local network interface is saturated; retaining data-heavy workload locally');
        continue;
      }
      if (net?.packetLossPct != null && net.packetLossPct > 25) {
        reject(`Peer network unstable (${net.packetLossPct}% failure rate > 25%)`);
        continue;
      }
      if (item.imageCachedOnPeer === false && item.peerAllowsImagePull === false) {
        reject('Required container image missing on peer and peer prohibits automatic pulls');
        continue;
      }
    } else if (req.targetInstallationId && req.targetInstallationId !== node.installationId) {
      reject('Explicit remote target selected');
      continue;
    }

    const inv = node.inventory;
    const cap = node.capacity;
    if (!inv || !cap) {
      reject('Inventory or capacity telemetry unavailable');
      continue;
    }
    if (req.requiredArch && inv.arch !== req.requiredArch) {
      reject(`Architecture mismatch (need ${req.requiredArch}, node has ${inv.arch})`);
      continue;
    }

    if (!node.isLocal) {
      if (!cap.eligible) {
        reject(`Peer capacity ineligible (${cap.reasonCodes.join(', ') || 'policy'})`);
        continue;
      }
      if (cap.eligibleCpuMillicores < req.cpuMillicores) {
        reject(`Insufficient CPU (${cap.eligibleCpuMillicores}m < ${req.cpuMillicores}m)`);
        continue;
      }
      if (cap.eligibleMemoryBytes < req.memoryBytes) {
        reject(`Insufficient memory (${Math.round(cap.eligibleMemoryBytes / 1048576)} MiB < ${Math.round(req.memoryBytes / 1048576)} MiB)`);
        continue;
      }
      if (cap.eligibleStorageBytes < req.storageBytes) {
        reject('Insufficient approved workload storage');
        continue;
      }
      if (req.runtime === 'docker' && !inv.capabilities.dockerIsolationSupported) {
        reject('Peer does not support isolated Docker runtime');
        continue;
      }
      if (req.runtime === 'kvm_libvirt' && !(inv.capabilities.kvmAvailable && inv.capabilities.libvirtAvailable)) {
        reject('Peer does not support KVM/libvirt VM runtime');
        continue;
      }
      if (req.runtime !== 'docker' && req.runtime !== 'kvm_libvirt') {
        reject(`Runtime "${req.runtime}" is not supported for cooperative offload`);
        continue;
      }
      if ((req.gpuCount ?? 0) > 0) {
        if ((cap.eligibleGpuCount ?? 0) < (req.gpuCount ?? 0)) {
          reject(`Insufficient eligible GPUs (${cap.eligibleGpuCount ?? 0} < ${req.gpuCount})`);
          continue;
        }
        if ((req.gpuMemoryBytes ?? 0) > (cap.eligibleGpuMemoryBytes ?? 0)) {
          reject(`Insufficient eligible GPU VRAM`);
          continue;
        }
      }
    } else {
      if (req.runtime === 'docker' && !inv.capabilities.dockerIsolationSupported) {
        reject('Local Docker isolation unavailable');
        continue;
      }
      if (req.runtime === 'kvm_libvirt' && !(inv.capabilities.kvmAvailable && inv.capabilities.libvirtAvailable)) {
        reject('Local KVM/libvirt VM isolation unavailable');
        continue;
      }
      if (inv.memory.availableBytes < req.memoryBytes) {
        reject('Insufficient local available RAM');
        continue;
      }
      if ((req.gpuCount ?? 0) > 0) {
        const localGpus = inv.gpus.filter((g) => g.driverAvailable && g.runtimeSupported);
        if (localGpus.length < (req.gpuCount ?? 0)) {
          reject(`Insufficient local GPUs (${localGpus.length} < ${req.gpuCount})`);
          continue;
        }
      }
    }

    // Never fabricate optimistic headroom from missing telemetry
    const telemetryPenalty = inv.telemetryComplete ? 0 : 25;
    const cpuUtil = inv.cpu.utilizationPct ?? (node.isLocal ? 75 : 85);
    const psiCpu = inv.cpu.psiSomeAvg10 ?? 0;
    const memAvailMb = inv.memory.availableBytes / (1024 * 1024);

    if (node.isLocal) {
      const headroomScore = Math.max(0, 100 - cpuUtil) * 1.4 - psiCpu * 2.5 + Math.min(40, memAvailMb / 256);
      const modeBias = item.localOverloaded ? -20 : item.mode === 'local_preferred' ? 40 : 15;
      const priorityBoost = req.priority * 0.15;
      const score = Math.round((headroomScore + modeBias + priorityBoost - telemetryPenalty) * 10) / 10;
      scored.push({
        ...base,
        eligible: true,
        score,
        estimatedQueueWaitMs: localQueueWaitMs,
        estimatedLocalCompletionMs,
        estimatedRemoteCompletionMs: estimatedLocalCompletionMs,
        estimatedBenefitMs: 0,
        estimatedImprovementPct: 0,
        envPrepMs: 0,
        rejectionReason: null,
      });
      continue;
    }

    const coordinationOverheadMs = 90 + rttMs * 2;
    const envPrepMs = item.imageCachedOnPeer === false ? 5000 : 120;
    const remoteQueueWaitMs = cap.activeWorkloadsCount * 350;
    // Host-wide core count cannot increase the CPU quota of one container.
    const localQuota = Math.min(req.cpuMillicores, localInv?.cpu.effectiveMillicores ?? req.cpuMillicores);
    const peerQuota = Math.min(req.cpuMillicores, inv.cpu.effectiveMillicores);
    const peerCpuSpeedRatio = Math.max(0.5, Math.min(2, peerQuota / Math.max(1, localQuota)));
    const remoteComputeMs = item.historicalPeerDurationMs ?? Math.round((baselineComputeMs * (1 + cpuUtil / 200)) / peerCpuSpeedRatio);
    const aggregationMs = req.distributionStrategy === 'parallel_batch' ? 35 : 15;
    const estimatedRemoteCompletionMs =
      coordinationOverheadMs +
      inputTransferMs +
      envPrepMs +
      remoteQueueWaitMs +
      remoteComputeMs +
      outputTransferMs +
      aggregationMs;

    const estimatedBenefitMs = estimatedLocalCompletionMs - estimatedRemoteCompletionMs;
    const estimatedImprovementPct =
      estimatedLocalCompletionMs > 0 ? Math.round((estimatedBenefitMs / estimatedLocalCompletionMs) * 1000) / 10 : 0;

    const minPct = item.minEstimatedImprovementPct ?? 10;
    const isPlanPlacedPartition = req.trigger === 'plan' && Boolean(req.targetInstallationId);
    const enforceBenefitGate =
      !isExplicitManualPlacement &&
      !isPlanPlacedPartition &&
      item.mode !== 'manual' &&
      (item.mode === 'balanced_execution' || item.mode === 'automatic_assistance' || item.mode === 'local_preferred');
    const localCanRun =
      localCandidate != null &&
      localCandidate.node.inventory?.capabilities.dockerIsolationSupported !== false &&
      (localCandidate.node.inventory?.memory.availableBytes ?? 0) >= req.memoryBytes;

    if (
      enforceBenefitGate &&
      localCanRun &&
      (networkConfidence === 'unknown' ||
        (networkConfidence === 'estimated' && item.requireVerifiedNetworkConfidence !== false && !(smallProbe && !item.requireVerifiedNetworkConfidence)))
    ) {
      reject(
        `Network measurement confidence is "${networkConfidence}"; preferring local execution where feasible`,
      );
      continue;
    }

    if (enforceBenefitGate && localCanRun && (estimatedBenefitMs < item.minEstimatedBenefitMs || estimatedImprovementPct < minPct)) {
      reject(
        `Estimated remote (${estimatedRemoteCompletionMs}ms) vs local (${estimatedLocalCompletionMs}ms) yields ${estimatedImprovementPct}% / ${estimatedBenefitMs}ms (requires >= ${minPct}% and >= ${item.minEstimatedBenefitMs}ms)`,
      );
      continue;
    }

    const headroomScore = Math.max(0, 100 - cpuUtil) * 1.4 - psiCpu * 2.5 + Math.min(40, memAvailMb / 256);
    const modeBias = item.localOverloaded ? 35 : item.mode === 'balanced_execution' ? 25 : 0;
    const transferPenalty = Math.min(50, base.estimatedTransferMs / 100 + (rttMs / 20));
    const jitterPenalty = Math.min(15, (net?.jitterMs ?? 0) / 10);
    const lossPenalty = (net?.packetLossPct ?? 0) * 1.5;
    const failurePenalty = (item.peerFailurePenalty ?? 0) * 15;
    const benefitBoost = Math.min(40, Math.max(-20, estimatedImprovementPct * 0.6));
    const priorityBoost = req.priority * 0.15;
    const score =
      Math.round(
        (headroomScore + modeBias + priorityBoost + benefitBoost - transferPenalty - jitterPenalty - lossPenalty - failurePenalty - telemetryPenalty) * 10,
      ) / 10;

    scored.push({
      ...base,
      eligible: true,
      score,
      estimatedQueueWaitMs: remoteQueueWaitMs,
      estimatedLocalCompletionMs,
      estimatedRemoteCompletionMs,
      estimatedBenefitMs,
      estimatedImprovementPct,
      envPrepMs,
      rejectionReason: null,
    });
  }

  const eligible = scored.filter((s) => s.eligible).sort((a, b) => b.score - a.score);
  const selected = eligible[0] ?? null;
  const summaryReason = selected
    ? selected.isLocal
      ? `Retained/scheduled on local host (${selected.serverName}, est ${selected.estimatedLocalCompletionMs}ms, score ${selected.score})`
      : `Scheduled on cooperative peer ${selected.serverName} (${selected.networkClass ?? 'peer'}, est ${selected.estimatedRemoteCompletionMs}ms vs local ${selected.estimatedLocalCompletionMs}ms, +${selected.estimatedImprovementPct}%, score ${selected.score})`
    : scored.map((c) => `${c.serverName}: ${c.rejectionReason}`).join('; ') || 'No eligible nodes';

  return { selected, all: scored, summaryReason };
}
