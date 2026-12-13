import type {
  ComputeNodeSummary,
  ComputeOverloadState,
  ComputeSchedulingCandidateView,
  ComputeSchedulingMode,
} from '@servix/types';

export interface OverloadTelemetryInput {
  cpuUtilizationPct: number | null;
  cpuPressureAvg10: number | null;
  availableMemoryBytes: number | null;
  memoryPressureAvg10: number | null;
  ioPressureAvg10: number | null;
  queuedCount: number;
  runningCount: number;
  oldestQueueWaitSec: number;
  activeRemoteOutCount: number;
  activeRemoteInCount: number;
}

export interface OverloadConfigThresholds {
  mode: ComputeSchedulingMode;
  consumptionEnabled: boolean;
  assistanceEnabled: boolean;
  cpuOverloadThresholdPct: number;
  memoryOverloadThresholdMb: number;
  cpuPsiOverloadThreshold: number;
  queueBacklogThreshold: number;
  queueWaitThresholdSec: number;
  sustainedSampleCount: number;
  recoveryHysteresisSec: number;
}

export interface OverloadEvaluationResult {
  nextState: ComputeOverloadState;
  reasons: string[];
  sustainedHits: number;
  overloaded: boolean;
}

/**
 * Hysteresis-driven autonomous local overload evaluator.
 * Distinguishes brief utilization spikes from sustained queue/resource pressure.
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

  if (telemetry.cpuUtilizationPct != null && telemetry.cpuUtilizationPct >= config.cpuOverloadThresholdPct) {
    reasons.push(`CPU utilization ${telemetry.cpuUtilizationPct.toFixed(1)}% >= ${config.cpuOverloadThresholdPct}%`);
  }
  if (telemetry.cpuPressureAvg10 != null && telemetry.cpuPressureAvg10 >= config.cpuPsiOverloadThreshold) {
    reasons.push(`CPU PSI avg10 ${telemetry.cpuPressureAvg10.toFixed(1)}% >= ${config.cpuPsiOverloadThreshold}%`);
  }
  const minMemBytes = config.memoryOverloadThresholdMb * 1024 * 1024;
  if (telemetry.availableMemoryBytes != null && telemetry.availableMemoryBytes < minMemBytes) {
    reasons.push(
      `Available RAM ${Math.round(telemetry.availableMemoryBytes / 1048576)} MiB < ${config.memoryOverloadThresholdMb} MiB`,
    );
  }
  if (telemetry.queuedCount >= config.queueBacklogThreshold) {
    reasons.push(`Pending queue depth ${telemetry.queuedCount} >= ${config.queueBacklogThreshold}`);
  }
  if (telemetry.oldestQueueWaitSec >= config.queueWaitThresholdSec) {
    reasons.push(`Oldest queued task waiting ${telemetry.oldestQueueWaitSec}s >= ${config.queueWaitThresholdSec}s`);
  }

  const overloadedRaw = reasons.length > 0;
  const sustainedHits = overloadedRaw ? Math.min(config.sustainedSampleCount + 5, previousHits + 1) : 0;
  const sustained = overloadedRaw && sustainedHits >= config.sustainedSampleCount;

  if (telemetry.activeRemoteInCount > 0 && !sustained) {
    return { nextState: 'receiving_assistance', reasons, sustainedHits, overloaded: false };
  }

  if (sustained) {
    const requesting =
      config.consumptionEnabled &&
      config.assistanceEnabled &&
      config.mode !== 'disabled' &&
      config.mode !== 'manual' &&
      telemetry.activeRemoteOutCount > 0;
    return {
      nextState: requesting ? 'requesting_assistance' : 'overloaded',
      reasons,
      sustainedHits,
      overloaded: true,
    };
  }

  if (overloadedRaw) {
    return { nextState: 'elevated_demand', reasons, sustainedHits, overloaded: false };
  }

  if (
    previousState === 'overloaded' ||
    previousState === 'requesting_assistance' ||
    previousState === 'recovering'
  ) {
    const recoveryAgeSec = overloadSince ? (now.getTime() - overloadSince.getTime()) / 1000 : config.recoveryHysteresisSec;
    if (recoveryAgeSec < config.recoveryHysteresisSec) {
      return { nextState: 'recovering', reasons: [], sustainedHits: 0, overloaded: false };
    }
  }

  return { nextState: 'normal', reasons: [], sustainedHits: 0, overloaded: false };
}

export interface WorkloadSchedulingRequest {
  cpuMillicores: number;
  memoryBytes: number;
  storageBytes: number;
  runtime: string;
  requiredArch: string | null;
  maxDurationSec: number;
  priority: number;
  inputBytes: number;
  capabilities: string[];
  distributionStrategy: string;
  allowedDestinations: string[];
  targetInstallationId?: string | null;
  hopCount: number;
}

export interface CandidateScoringInput {
  node: ComputeNodeSummary;
  mode: ComputeSchedulingMode;
  consumptionEnabled: boolean;
  allowedProviders: string[];
  localOverloaded: boolean;
  minEstimatedBenefitMs: number;
  assumedBandwidthBytesPerSec?: number;
  peerFailurePenalty?: number;
}

/**
 * Deterministic multi-factor candidate scoring across local and authorized peers.
 * Explains every candidate selection and rejection reason transparently.
 */
export function scoreCandidateNodes(
  req: WorkloadSchedulingRequest,
  candidates: CandidateScoringInput[],
): { selected: ComputeSchedulingCandidateView | null; all: ComputeSchedulingCandidateView[]; summaryReason: string } {
  const scored: ComputeSchedulingCandidateView[] = [];
  const bw = Math.max(1_000_000, candidates[0]?.assumedBandwidthBytesPerSec ?? 25 * 1024 * 1024);

  for (const item of candidates) {
    const { node } = item;
    const base = {
      installationId: node.installationId,
      serverName: node.serverName,
      isLocal: node.isLocal,
      estimatedQueueWaitMs: 0,
      estimatedTransferMs: node.isLocal ? 0 : Math.round((req.inputBytes / bw) * 1000) + 120,
      estimatedBenefitMs: 0,
    };

    const reject = (reason: string) => {
      scored.push({ ...base, eligible: false, score: -1, rejectionReason: reason });
    };

    if (req.targetInstallationId && node.installationId !== req.targetInstallationId) {
      reject('Target server pinned to a different installation');
      continue;
    }
    if (req.allowedDestinations.length > 0 && !req.allowedDestinations.includes(node.installationId)) {
      reject('Not in workload allowedDestinations list');
      continue;
    }

    if (!node.isLocal) {
      if (req.hopCount >= 1) {
        reject('Anti-loop policy blocks forwarding incoming peer workloads');
        continue;
      }
      if (req.capabilities.includes('local_only') || req.distributionStrategy === 'local_only' || !req.capabilities.includes('remotely_executable')) {
        reject('Workload is restricted to local execution');
        continue;
      }
      if (item.mode === 'disabled') {
        reject('Scheduling mode is disabled');
        continue;
      }
      if (item.mode !== 'manual' && !item.consumptionEnabled) {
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
      if (!inv.capabilities.dockerIsolationSupported && req.runtime === 'docker') {
        reject('Peer does not support isolated Docker runtime');
        continue;
      }
    } else {
      if (req.runtime === 'docker' && !inv.capabilities.dockerIsolationSupported) {
        reject('Local Docker isolation unavailable');
        continue;
      }
      if (inv.memory.availableBytes < req.memoryBytes) {
        reject('Insufficient local available RAM');
        continue;
      }
    }

    const cpuUtil = inv.cpu.utilizationPct ?? 50;
    const psiCpu = inv.cpu.psiSomeAvg10 ?? 0;
    const memAvailMb = inv.memory.availableBytes / (1024 * 1024);
    const localQueueWaitMs = node.isLocal && item.localOverloaded ? Math.min(120_000, Math.round((cpuUtil / 20) * 1500)) : 0;
    const estimatedQueueWaitMs = node.isLocal ? localQueueWaitMs : cap.activeWorkloadsCount * 400;
    const estimatedBenefitMs = node.isLocal
      ? 0
      : Math.max(0, Math.round(req.maxDurationSec * 200 * (item.localOverloaded ? 1.5 : 1) - base.estimatedTransferMs - estimatedQueueWaitMs));

    if (!node.isLocal && item.mode === 'balanced_execution' && estimatedBenefitMs < item.minEstimatedBenefitMs) {
      reject(`Transfer overhead (${base.estimatedTransferMs}ms) exceeds minimum benefit (${item.minEstimatedBenefitMs}ms)`);
      continue;
    }

    const headroomScore = Math.max(0, 100 - cpuUtil) * 1.4 - psiCpu * 2.5 + Math.min(40, memAvailMb / 256);
    const modeBias = node.isLocal
      ? (item.localOverloaded ? -20 : item.mode === 'local_preferred' ? 40 : 15)
      : (item.localOverloaded ? 35 : item.mode === 'balanced_execution' ? 25 : 0);
    const transferPenalty = Math.min(45, base.estimatedTransferMs / 100);
    const failurePenalty = (item.peerFailurePenalty ?? 0) * 15;
    const priorityBoost = req.priority * 0.15;
    const score = Math.round((headroomScore + modeBias + priorityBoost - transferPenalty - failurePenalty) * 10) / 10;

    scored.push({
      ...base,
      eligible: true,
      score,
      estimatedQueueWaitMs,
      estimatedBenefitMs,
      rejectionReason: null,
    });
  }

  const eligible = scored.filter((s) => s.eligible).sort((a, b) => b.score - a.score);
  const selected = eligible[0] ?? null;
  const summaryReason = selected
    ? selected.isLocal
      ? `Scheduled on local host (${selected.serverName}, score ${selected.score})`
      : `Scheduled on cooperative peer ${selected.serverName} (score ${selected.score}, transfer ~${selected.estimatedTransferMs}ms)`
    : scored.map((c) => `${c.serverName}: ${c.rejectionReason}`).join('; ') || 'No eligible nodes';

  return { selected, all: scored, summaryReason };
}
