// Author: RAUSHAN KUMAR CHAUDHARY
import { analyzeDag } from './dag-engine.js';
export type PartitionStrategy =
  'item' | 'range' | 'file' | 'byte_range' | 'application_defined' | 'dependency_aware';
export interface PartitionDomain {
  strategy: PartitionStrategy;
  total: number;
  files?: string[];
  /** Dependencies keyed by zero-based unit, before contiguous grouping. */
  dependencies?: Record<number, number[]>;
}
export interface PartitionNode {
  nodeId: string;
  effectiveCpuMillicores: number;
  speedFactor?: number;
  capacityShare?: number;
  /** Historical throughput relative to the nominal speed of this node. */
  historicalThroughput?: number;
}
export interface PartitionPlanRequest {
  nodes: PartitionNode[];
  strategy?: PartitionStrategy;
  minPartitionSize?: number;
  maxPartitionSize?: number;
  maxPartitions?: number;
  maxConcurrentPartitions?: number;
  minEstimatedDurationMs?: number;
  perItemMs?: number;
  maxTransferOverheadPct?: number;
  transferMsPerPartition?: number;
}
export interface PlannedPartitionSpec {
  partitionId: string;
  strategy: PartitionStrategy;
  nodeId: string;
  start: number;
  end: number;
  offsetStart?: number;
  offsetEnd?: number;
  files?: string[];
  dependsOn: string[];
  input?: Record<string, unknown>;
  operation?: string;
}
export interface PartitionGenerationResult {
  partitions: PlannedPartitionSpec[];
  maxConcurrentPartitions: number;
}
const positiveInt = (v: number) => Number.isSafeInteger(v) && v > 0;

export function verifyPartitionCoverage(domain: PartitionDomain, parts: PlannedPartitionSpec[]) {
  const gaps: string[] = [],
    overlaps: string[] = [],
    errors: string[] = [];
  const { total, strategy, files } = domain;
  if (!positiveInt(total)) errors.push('Expected a positive integer domain');
  if (strategy === 'file' && (files?.length !== total || new Set(files).size !== total))
    errors.push('Invalid file domain');
  const ids = new Set<string>();
  let cursor = 0;
  for (const p of [...parts].sort((a, b) => a.start - b.start)) {
    if (ids.has(p.partitionId)) errors.push('Duplicate partition ' + p.partitionId);
    ids.add(p.partitionId);
    const { start, end } = p;
    if (
      p.strategy !== strategy ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end <= start ||
      end > total
    ) {
      errors.push('Invalid range or strategy for ' + p.partitionId);
      continue;
    }
    if (strategy === 'byte_range' && (p.offsetStart !== start || p.offsetEnd !== end))
      errors.push('Byte offsets disagree with range');
    if (
      strategy === 'file' &&
      (p.files?.length !== end - start || p.files.some((file, i) => file !== files?.[start + i]))
    )
      errors.push('File coverage mismatch');
    if (start > cursor) gaps.push(`[${cursor}, ${start})`);
    if (start < cursor) overlaps.push(`[${start}, ${Math.min(cursor, end)})`);
    cursor = Math.max(cursor, end);
  }
  if (cursor < total) gaps.push(`[${cursor}, ${total})`);
  return { valid: !errors.length && !gaps.length && !overlaps.length, errors, gaps, overlaps };
}

export function generatePartitions(
  req: PartitionPlanRequest & PartitionDomain,
): PartitionGenerationResult {
  const {
    nodes,
    total,
    strategy,
    maxPartitionSize: max = total,
    minPartitionSize: min = 1,
    maxPartitions = total,
    maxConcurrentPartitions = nodes.length,
    perItemMs,
    minEstimatedDurationMs = 0,
    transferMsPerPartition = 0,
    maxTransferOverheadPct = 100,
  } = req;
  if (
    ![total, max, min, maxPartitions, maxConcurrentPartitions].every(positiveInt) ||
    ![minEstimatedDurationMs, transferMsPerPartition, maxTransferOverheadPct].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) ||
    maxTransferOverheadPct > 100
  )
    throw new Error('Invalid partition bounds');
  const durationFloor = Math.max(
    minEstimatedDurationMs,
    transferMsPerPartition ? (transferMsPerPartition * 100) / maxTransferOverheadPct : 0,
  );
  if (durationFloor && (!perItemMs || !Number.isFinite(perItemMs) || perItemMs <= 0))
    throw new Error('Overhead bounds need a positive per-item estimate');
  const floor = Math.max(min, durationFloor ? Math.ceil(durationFloor / perItemMs!) : 1);
  const candidates = nodes
    .map((n) => ({
      nodeId: n.nodeId,
      weight:
        n.effectiveCpuMillicores *
        (n.speedFactor ?? 1) *
        (n.capacityShare ?? 1) *
        (n.historicalThroughput ?? 1),
    }))
    .filter((n) => n.nodeId && Number.isFinite(n.weight) && n.weight > 0)
    .sort((a, b) => b.weight - a.weight);
  if (!candidates.length || new Set(candidates.map((n) => n.nodeId)).size !== candidates.length)
    throw new Error('Expected unique eligible nodes');
  const required = Math.ceil(total / max);
  const count = Math.min(
    Math.max(required, candidates.length),
    maxPartitions,
    Math.floor(total / floor),
  );
  if (count < required || max < floor)
    throw new Error('Size, duration or transfer bounds cannot be satisfied');
  // Extra chunks forced by the size ceiling execute in waves.
  const slots = Array.from({ length: count }, (_, i) => candidates[i % candidates.length]);
  let remaining = total,
    weight = slots.reduce((sum, n) => sum + n.weight, 0);
  const partitions = slots.map(({ nodeId, weight: w }, i): PlannedPartitionSpec => {
    const rest = count - i - 1;
    const lower = Math.max(floor, remaining - rest * max),
      upper = Math.min(max, remaining - rest * floor);
    const size = Math.min(upper, Math.max(lower, Math.round(remaining * (w / weight))));
    const start = total - remaining,
      end = start + size;
    weight -= w;
    remaining -= size;
    return {
      partitionId: 'p' + i,
      strategy,
      nodeId,
      start,
      end,
      dependsOn: [],
      ...(strategy === 'file' ? { files: req.files?.slice(start, end) } : {}),
      ...(strategy === 'byte_range' ? { offsetStart: start, offsetEnd: end } : {}),
    };
  });
  if (!verifyPartitionCoverage(req, partitions).valid)
    throw new Error('Invalid partition coverage');
  if (strategy === 'dependency_aware') {
    const owner = (unit: number) => {
      const part = partitions.find(
        (p) => Number.isSafeInteger(unit) && unit >= p.start && unit < p.end,
      );
      if (!part) throw new Error('Unknown dependency unit');
      return part;
    };
    for (const [key, deps] of Object.entries(req.dependencies ?? {})) {
      const part = owner(Number(key));
      for (const dep of deps) {
        const upstream = owner(dep);
        if (upstream === part) {
          if (dep >= Number(key)) throw new Error('Invalid dependency within ordered partition');
        } else if (!part.dependsOn.includes(upstream.partitionId))
          part.dependsOn.push(upstream.partitionId);
      }
    }
    analyzeDag(
      partitions.map((p) => ({ id: p.partitionId, durationMs: 0, dependsOn: p.dependsOn })),
    );
  }
  return { partitions, maxConcurrentPartitions: Math.min(count, maxConcurrentPartitions) };
}
