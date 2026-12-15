// Author: RAUSHAN KUMAR CHAUDHARY
import { generatePartitions } from './partition-engine.js';

export type NetworkConfidence = 'measured' | 'historical' | 'estimated' | 'unknown';
export type WholeWorkloadPlan =
  | 'local_only'
  | 'complete_remote_offload'
  | 'local_plus_one_remote'
  | 'local_plus_multi_remote'
  | 'remote_only';
interface Executor {
  nodeId: string;
  /** Serial time for the whole input at the node's effective CPU speed. */
  executionMs: number;
  feasible?: boolean;
  queueMs?: number;
  prepMs?: number;
  concurrency?: number;
}
interface Remote extends Executor {
  network: { confidence: NetworkConfidence; bytesPerSec: number; latencyMs: number; freshProbe?: boolean };
  cachedDigests?: string[];
}
export interface WholeWorkloadPlanRequest {
  local: Executor;
  remotes: Remote[];
  remotelyExecutable: boolean;
  partitionable: boolean;
  totalItems: number;
  maxPartitions?: number;
  minPartitionSize?: number;
  inputBytes: number;
  outputBytes: number;
  /** A cold peer needs this entire file even when it receives a small partition. */
  fixedInputArtifact?: { sha256: string; bytes: number };
  inputArtifacts?: Array<{ sha256: string; bytes: number }>;
  /** Multiplier on concurrent link times, 1 for independent links. */
  sharedBottleneckFactor?: number;
  minImprovementPct?: number;
  minAbsoluteSavingMs?: number;
  planningMs?: number;
  reservationMs?: number;
  aggregationMs?: number;
  validationMs?: number;
}
interface Candidate {
  plan: WholeWorkloadPlan;
  feasible: boolean;
  estimatedMs: number;
  reasons: string[];
  allocations: Record<string, number>;
  inputTransferMs: number;
  outputTransferMs: number;
  criticalExecutionMs: number;
}
export interface WholeWorkloadPlanResult {
  chosenPlan: WholeWorkloadPlan | null;
  candidates: Candidate[];
  confidenceBreakdown: Record<string, NetworkConfidence>;
  reasons: string[];
}

export function planWholeWorkload(req: WholeWorkloadPlanRequest): WholeWorkloadPlanResult {
  const {
    local,
    remotes,
    totalItems,
    sharedBottleneckFactor = 1,
    minImprovementPct = 10,
    minAbsoluteSavingMs = 250,
    planningMs = 10,
    reservationMs = 20,
    aggregationMs = 10,
    validationMs = 5,
  } = req;
  const all = [local, ...remotes];
  const nonnegative = (n: number) => Number.isFinite(n) && n >= 0;
  if (
    !Number.isSafeInteger(totalItems) ||
    totalItems <= 0 ||
    ![req.maxPartitions ?? totalItems, req.minPartitionSize ?? 1].every(
      n => Number.isSafeInteger(n) && n > 0,
    ) ||
    !Number.isFinite(sharedBottleneckFactor) ||
    sharedBottleneckFactor < 1 ||
    new Set(all.map((n) => n.nodeId)).size !== all.length ||
    ![
      req.inputBytes,
      req.fixedInputArtifact?.bytes ?? 0,
      req.outputBytes,
      planningMs,
      reservationMs,
      aggregationMs,
      validationMs,
      minImprovementPct,
      minAbsoluteSavingMs,
      ...(req.inputArtifacts ?? []).map((a) => a.bytes),
    ].every(nonnegative) ||
    all.some(
      (n) =>
        !n.nodeId ||
        !nonnegative(n.executionMs) ||
        !nonnegative(n.queueMs ?? 0) ||
        !nonnegative(n.prepMs ?? 0) ||
        !Number.isSafeInteger(n.concurrency ?? 1) ||
        (n.concurrency ?? 1) < 1,
    )
  )
    throw new Error('Invalid workload cost inputs');
  const localOK = local.feasible !== false;
  const confidenceBreakdown = Object.fromEntries(
    remotes.map((n) => [n.nodeId, n.network.confidence]),
  );
  const excluded: string[] = [];
  const eligible = remotes.filter((n) => {
    const { confidence, bytesPerSec, latencyMs } = n.network;
    if (
      n.feasible === false ||
      !nonnegative(latencyMs) ||
      !Number.isFinite(bytesPerSec) ||
      bytesPerSec <= 0 ||
      (localOK && confidence !== 'measured' && confidence !== 'historical' &&
        !(confidence === 'estimated' && n.network.freshProbe && req.inputBytes + req.outputBytes <= 64 * 1024))
    ) {
      excluded.push(`${n.nodeId} unavailable or insufficient network confidence (${confidence})`);
      return false;
    }
    return true;
  });
  const limitBySize = Math.max(1, Math.floor(totalItems / (req.minPartitionSize ?? 1)));
  const maxParts = req.partitionable ? Math.min(req.maxPartitions ?? totalItems, limitBySize) : 1;
  // A split assigns one partition per node. A single node may run several chunks.
  const time = (n: Executor, split = false) => {
    const slots = split ? 1 : Math.min(n.concurrency ?? 1, maxParts);
    return n.executionMs * Math.ceil(totalItems / slots) / totalItems;
  };
  const unavailable = (plan: WholeWorkloadPlan, ...reasons: string[]): Candidate => ({
    plan,
    feasible: false,
    estimatedMs: Infinity,
    reasons,
    allocations: {},
    inputTransferMs: 0,
    outputTransferMs: 0,
    criticalExecutionMs: 0,
  });
  const baseline: Candidate = localOK
    ? {
        plan: 'local_only',
        feasible: true,
        estimatedMs: (local.queueMs ?? 0) + (local.prepMs ?? 0) + time(local) + validationMs,
        allocations: { [local.nodeId]: totalItems },
        inputTransferMs: 0,
        outputTransferMs: 0,
        criticalExecutionMs: time(local),
        reasons: [],
      }
    : unavailable('local_only', 'Local capacity unavailable');
  function evaluate(plan: WholeWorkloadPlan, hosts: Remote[], includeLocal: boolean): Candidate {
    const executors = includeLocal ? [local, ...hosts] : hosts;
    const split = executors.length > 1;
    const { partitions } = generatePartitions({
      strategy: 'item',
      total: totalItems,
      minPartitionSize: Math.min(totalItems, req.minPartitionSize ?? 1),
      nodes: executors.map((n) => ({
        nodeId: n.nodeId,
        effectiveCpuMillicores: 1 / Math.max(time(n, split), 0.001),
      })),
    });
    const allocations = Object.fromEntries(partitions.map((p) => [p.nodeId, p.end - p.start]));
    let inputTransferMs = 0,
      outputTransferMs = 0,
      criticalExecutionMs = 0;
    for (const n of executors) {
      const fraction = allocations[n.nodeId] / totalItems;
      const runtime = time(n, split) * fraction;
      criticalExecutionMs = Math.max(
        criticalExecutionMs,
        (n.prepMs ?? 0) + (n.queueMs ?? 0) + runtime,
      );
    }
    for (const n of hosts) {
      const { bytesPerSec, latencyMs } = n.network;
      const fraction = allocations[n.nodeId] / totalItems;
      const cache = new Set(n.cachedDigests);
      const cached = (req.inputArtifacts ?? []).reduce(
        (sum, a) => sum + (cache.has(a.sha256) ? a.bytes : 0),
        0,
      );
      const fixed = req.fixedInputArtifact;
      const coldBytes = fixed && !cache.has(fixed.sha256) ? fixed.bytes : 0;
      const transfer = (bytes: number, extra = 0) =>
        latencyMs +
        ((1000 * (bytes * fraction + extra)) / bytesPerSec) * (hosts.length > 1 ? sharedBottleneckFactor : 1);
      inputTransferMs = Math.max(inputTransferMs, transfer(Math.max(0, req.inputBytes - cached), coldBytes));
      outputTransferMs = Math.max(outputTransferMs, transfer(req.outputBytes));
    }
    const estimatedMs =
      (split ? planningMs + aggregationMs : 0) +
      reservationMs +
      inputTransferMs +
      criticalExecutionMs +
      outputTransferMs +
      validationMs;
    return {
      plan,
      estimatedMs,
      allocations,
      criticalExecutionMs,
      inputTransferMs,
      outputTransferMs,
      feasible: true,
      reasons: [],
    };
  }
  function best(plan: WholeWorkloadPlan, includeLocal: boolean, multi: boolean) {
    if (req.remotelyExecutable !== true)
      return unavailable(plan, 'Remote execution is not declared');
    if (includeLocal && !localOK) return unavailable(plan, 'Local capacity unavailable');
    if ((includeLocal || multi) && req.partitionable !== true)
      return unavailable(plan, 'No safe partitioning declared');
    const limit = maxParts - Number(includeLocal);
    if (limit < (multi ? 2 : 1) || eligible.length < (multi ? 2 : 1))
      return unavailable(plan, 'Insufficient nodes or work units', ...excluded);
    // Evaluate single peers and prefixes ranked by end-to-end offload cost.
    const ranked = eligible
      .map((n) => ({ n, c: evaluate(plan, [n], includeLocal) }))
      .sort((a, b) => a.c.estimatedMs - b.c.estimatedMs);
    if (!multi) return ranked[0].c;
    let winner = unavailable(plan, 'No feasible group');
    for (let i = 2; i <= Math.min(limit, ranked.length); i++) {
      const option = evaluate(
        plan,
        ranked.slice(0, i).map((r) => r.n),
        includeLocal,
      );
      if (option.estimatedMs < winner.estimatedMs) winner = option;
    }
    return winner;
  }
  const candidates = [
    baseline,
    best('complete_remote_offload', false, false),
    best('local_plus_one_remote', true, false),
    best('local_plus_multi_remote', true, true),
    best('remote_only', false, true),
  ];
  const fastest = candidates
    .filter((c) => c.feasible)
    .sort((a, b) => a.estimatedMs - b.estimatedMs)[0];
  const reasons = [...excluded];
  let chosenPlan = fastest?.plan ?? null;
  if (!fastest) reasons.push('No feasible execution plan');
  else if (!localOK)
    reasons.push('Local capacity unavailable, selected fastest eligible remote plan');
  else if (fastest === baseline)
    reasons.push(
      'No eligible remote plan beats local execution including transfers and coordination',
    );
  else {
    const saving = baseline.estimatedMs - fastest.estimatedMs;
    const pct = (100 * saving) / baseline.estimatedMs;
    if (saving < minAbsoluteSavingMs || pct < minImprovementPct) {
      chosenPlan = 'local_only';
      reasons.push(
        `Saving of ${saving.toFixed(1)} ms (${pct.toFixed(1)}%) falls below required ${minAbsoluteSavingMs} ms and ${minImprovementPct}%`,
      );
    } else
      reasons.push(
        `${chosenPlan} saves ${saving.toFixed(1)} ms (${pct.toFixed(1)}%) including transfers and coordination`,
      );
  }
  return { chosenPlan, candidates, confidenceBreakdown, reasons };
}
