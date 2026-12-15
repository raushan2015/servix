// Author: RAUSHAN KUMAR CHAUDHARY
import { digestJson, sha256 } from '../adapters/integrity.js';

export interface PartitionFence {
  partitionId: string;
  activeAttemptId: string;
  claimVersion: number;
}
export interface PartitionResult<T> {
  partitionId: string;
  attemptId: string;
  claimVersion: number;
  idempotencyKey: string;
  data: T;
  checksumSha256: string;
}
export type AggregationStrategy =
  | 'ordered_concat'
  | 'file_collection'
  | 'associative_numeric'
  | 'record_merge'
  | 'media_assembly'
  | 'custom';
export interface AggregationRequest<T> {
  strategy: AggregationStrategy;
  required: PartitionFence[];
  partials: PartitionResult<T>[];
  failures?: Array<Omit<PartitionResult<T>, 'data' | 'checksumSha256'> & { reason: string }>;
  operation?: 'sum' | 'count' | 'min' | 'max' | 'avg';
  combine?: (ordered: T[]) => unknown;
  expectedChecksumSha256?: string;
}
function combineNumeric(values: unknown[], operation: AggregationRequest<unknown>['operation']) {
  if (operation === 'avg') {
    let sum = 0,
      count = 0;
    for (const value of values) {
      if (
        !value ||
        typeof value !== 'object' ||
        !('sum' in value) ||
        !('count' in value) ||
        typeof value.sum !== 'number' ||
        !Number.isFinite(value.sum) ||
        typeof value.count !== 'number' ||
        !Number.isSafeInteger(value.count) ||
        value.count < 0
      )
        throw new Error('Expected sum and count');
      sum += value.sum;
      count += value.count;
    }
    return count ? sum / count : null;
  }
  const numbers = values.map((v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Expected numeric partial');
    return v;
  });
  return numbers.reduce((a, b) =>
    operation === 'min' ? Math.min(a, b) : operation === 'max' ? Math.max(a, b) : a + b,
  );
}
function combine<T>(req: AggregationRequest<T>, values: T[]): unknown {
  switch (req.strategy) {
    case 'associative_numeric':
      return combineNumeric(values, req.operation);
    case 'ordered_concat':
      if (values.every((v) => typeof v === 'string')) return values.join('');
      if (values.every((v) => Buffer.isBuffer(v))) return Buffer.concat(values);
      throw new Error('Expected strings or buffers');
    case 'file_collection':
    case 'record_merge':
      if (!values.every(Array.isArray)) throw new Error('Expected arrays');
      return values.flat();
    case 'media_assembly':
    case 'custom':
      if (!req.combine) throw new Error('A compatible assembly function is required');
      return req.combine(values);
  }
}

export function aggregatePartitionResults<T>(req: AggregationRequest<T>) {
  const fences = new Map(req.required.map((f) => [f.partitionId, f]));
  if (!fences.size || fences.size !== req.required.length)
    throw new Error('Missing or duplicate required partition');
  const accepted = new Map<string, T>(),
    seen = new Set<string>(),
    keys = new Set<string>();
  const failures = req.failures ?? [];
  for (const result of [...req.partials, ...failures]) {
    const { partitionId, attemptId, claimVersion, idempotencyKey } = result;
    const fence = fences.get(partitionId);
    if (
      !fence ||
      !attemptId ||
      attemptId !== fence.activeAttemptId ||
      !Number.isSafeInteger(claimVersion) ||
      claimVersion < 0 ||
      claimVersion !== fence.claimVersion
    )
      throw new Error('Attempt fence rejected ' + partitionId);
    if (seen.has(partitionId) || !idempotencyKey || keys.has(idempotencyKey))
      throw new Error('Duplicate partition or invalid idempotency key');
    seen.add(partitionId);
    keys.add(idempotencyKey);
    if ('data' in result) {
      if (resultDigest(result.data) !== result.checksumSha256)
        throw new Error('Partial checksum mismatch for ' + partitionId);
      accepted.set(partitionId, result.data);
    }
  }
  const missing = [...fences.keys()].filter((id) => !seen.has(id));
  if (missing.length || failures.length) return { complete: false as const, missing, failures };
  const output = combine(
    req,
    [...fences.keys()].map((id) => accepted.get(id)!),
  );
  const checksumSha256 = resultDigest(output);
  if (req.expectedChecksumSha256 !== undefined && req.expectedChecksumSha256 !== checksumSha256)
    throw new Error('Parent checksum mismatch');
  return { complete: true as const, output, checksumSha256 };
}
export function resultDigest(value: unknown) {
  return Buffer.isBuffer(value) || typeof value === 'string' ? sha256(value) : digestJson(value);
}
