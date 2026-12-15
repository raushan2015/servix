// Author: RAUSHAN KUMAR CHAUDHARY
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  AdapterInspectionResult,
  ApplicationCapability,
  ComputeApplicationAdapter,
  LogicalWorkloadInput,
  NodeProfile,
  PartialArtifactInput,
  PartitionPlanRequest,
  PlannedPartitionSpec,
  VerifiedPartialResult,
  AggregatedResultBundle,
} from './adapter.types.js';
import {
  generatePartitions,
  verifyPartitionCoverage,
  type PartitionDomain,
} from '../planner/partition-engine.js';
import { analyzeWorkloadCapabilities } from './capability-analyzer.js';
import { sha256, digestJson } from './integrity.js';

export abstract class ApplicationAdapter<
  I extends Record<string, unknown>,
  P extends { start: number; end: number },
  O extends Record<string, unknown>,
> implements ComputeApplicationAdapter<I, P, O> {
  abstract readonly adapterId: string;
  readonly version = '1.0.0';
  abstract readonly supportedCategories: string[];
  abstract readonly supportedOperations: string[];
  readonly capabilityDefaults: readonly ApplicationCapability[] = [
    'remotely_executable',
    'independently_executable',
    'partitionable',
    'parallelizable',
    'stateless',
    'idempotent',
    'restartable',
    'replicable',
  ];
  abstract parseInput(spec: LogicalWorkloadInput): I;
  protected abstract domain(input: I): PartitionDomain;
  protected abstract select(input: I, p: PlannedPartitionSpec): Record<string, unknown>;
  protected abstract parsePartial(value: unknown): P;
  protected abstract merge(spec: LogicalWorkloadInput, ordered: P[]): O | Promise<O>;
  protected abstract checkOutput(spec: LogicalWorkloadInput, output: O): boolean;
  protected abstract readonly defaultItemMs: number;

  private checked(spec: LogicalWorkloadInput) {
    if (
      (spec.adapterId && spec.adapterId !== this.adapterId) ||
      (spec.adapterVersion && spec.adapterVersion !== this.version) ||
      (spec.category && !this.supportedCategories.includes(spec.category)) ||
      !spec.operation ||
      !this.supportedOperations.includes(spec.operation)
    )
      throw new Error('Unsupported adapter, category, version or operation ' + spec.operation);
    return this.parseInput(spec);
  }
  validateCompatibility(spec: LogicalWorkloadInput) {
    try {
      this.checked(spec);
      return { compatible: true, reasons: [] as string[] };
    } catch (error) {
      return { compatible: false, reasons: [String(error)] };
    }
  }
  countUnits(spec: LogicalWorkloadInput) {
    return this.domain(this.parseInput(spec)).total;
  }
  inspectWorkload(spec: LogicalWorkloadInput): AdapterInspectionResult {
    const { compatible } = this.validateCompatibility(spec);
    const result = analyzeWorkloadCapabilities(spec, this);
    const unitCount = compatible ? this.countUnits(spec) : 0;
    return { adapterId: this.adapterId, version: this.version, compatible, ...result, unitCount };
  }
  estimateResources(spec: LogicalWorkloadInput, partitionCount = 1) {
    if (!Number.isSafeInteger(partitionCount) || partitionCount < 1)
      throw new Error('Invalid partition count');
    const { inputBytes, expectedOutputBytes } = this.estimateTransferRequirements(spec);
    const bytes = Math.ceil((inputBytes + expectedOutputBytes) / partitionCount);
    return {
      cpuMillicores: spec.cpuMillicores ?? 1000,
      memoryBytes: spec.memoryBytes ?? 128 * 1024 ** 2 + bytes,
      storageBytes: spec.storageBytes ?? Math.max(16 * 1024 ** 2, bytes),
      maxDurationSec:
        spec.maxDurationSec ??
        Math.max(
          120,
          Math.ceil(
            this.estimateExecutionTime(spec, { effectiveCpuMillicores: 1000, arch: 'generic' })
              .estimatedMs /
              partitionCount /
              500,
          ),
        ),
    };
  }
  estimateExecutionTime(spec: LogicalWorkloadInput, node: NodeProfile, partitionWeight?: number) {
    const units = partitionWeight ?? this.domain(this.checked(spec)).total;
    const perItemMs =
      ((spec.perItemMs ?? this.defaultItemMs) * 1000) /
      (node.effectiveCpuMillicores * (node.speedFactor ?? 1));
    if (!Number.isFinite(perItemMs) || perItemMs <= 0 || !Number.isFinite(units) || units <= 0)
      throw new Error('Invalid execution estimate');
    return { estimatedMs: Math.ceil(units * perItemMs), perItemMs };
  }
  estimateTransferRequirements(spec: LogicalWorkloadInput, p?: PlannedPartitionSpec) {
    const input = this.checked(spec);
    const domain = this.domain(input);
    const fraction = p ? (p.end - p.start) / domain.total : 1;
    const selected = p ? this.select(input, p) : input;
    const assets = selected.items ?? selected.segments ?? selected.files;
    let bytes = 0;
    const cacheableDigests: string[] = [];
    if (Array.isArray(assets)) {
      for (const item of assets) {
        bytes += item.bytes ?? (item.data ? Buffer.byteLength(item.data) : 0);
        if (item.sha256) cacheableDigests.push(item.sha256);
      }
    }
    const inputBytes =
      bytes ||
      Math.ceil(
        (spec.inputBytes ?? (typeof input.data === 'string' ? Buffer.byteLength(input.data) : 0)) *
          fraction,
      );
    return {
      inputBytes,
      expectedOutputBytes:
        spec.expectedOutputBytes === undefined
          ? inputBytes
          : Math.ceil(spec.expectedOutputBytes * fraction),
      cacheableDigests,
    };
  }
  createPartitions(spec: LogicalWorkloadInput, plan: PartitionPlanRequest) {
    const input = this.checked(spec);
    const domain = this.domain(input);
    if (plan.strategy && plan.strategy !== domain.strategy)
      throw new Error('Unsupported partition strategy for this input');
    const result = generatePartitions({
      ...plan,
      ...domain,
      perItemMs: plan.perItemMs ?? spec.perItemMs ?? this.defaultItemMs,
    });
    if (
      result.partitions.length > 1 &&
      !analyzeWorkloadCapabilities(spec, this).capabilities.includes('partitionable')
    )
      throw new Error('Execution policy forbids partitioning');
    for (const p of result.partitions) {
      p.input = this.select(input, p);
      p.operation = spec.operation;
    }
    return result;
  }
  validatePartitions(spec: LogicalWorkloadInput, partitions: PlannedPartitionSpec[]) {
    const input = this.checked(spec);
    const result = verifyPartitionCoverage(this.domain(input), partitions);
    if (
      partitions.length > 1 &&
      !analyzeWorkloadCapabilities(spec, this).capabilities.includes('partitionable')
    )
      result.errors.push('Execution policy forbids partitioning');
    if (result.valid)
      for (const p of partitions) {
        if (
          p.operation !== spec.operation ||
          !p.input ||
          digestJson(p.input) !== digestJson(this.select(input, p))
        )
          result.errors.push('Partition input mismatch ' + p.partitionId);
      }
    return { ...result, valid: result.valid && !result.errors.length };
  }
  async prepareExecution(partition: PlannedPartitionSpec, ctx: { workspaceDir?: string }) {
    if (
      !partition.operation ||
      !this.supportedOperations.includes(partition.operation) ||
      !partition.input
    )
      throw new Error('Missing partition input');
    const serialized = JSON.stringify(partition);
    // Stage large inline payloads outside argv in a private per-attempt workspace.
    if (ctx.workspaceDir)
      await writeFile(join(ctx.workspaceDir, 'partition.json'), serialized, {
        flag: 'wx',
        mode: 0o600,
      });
    else if (Buffer.byteLength(serialized) > 120 * 1024)
      throw new Error('Large partition requires a workspace directory');
    const outputDeclarations: Array<{
      relativePath: string;
      format: 'json' | 'file';
      maxBytes: number;
    }> = [{ relativePath: 'partial.json', format: 'json', maxBytes: 256 * 1024 ** 2 }];
    return {
      command: ['node', fileURLToPath(new URL('./partition-runner.js', import.meta.url))],
      args: [this.adapterId, ...(ctx.workspaceDir ? [] : [serialized])],
      env: { WORKSPACE_DIR: ctx.workspaceDir ?? '.' },
      outputDeclarations,
    };
  }
  async collectPartialResults(
    partitionId: string,
    attemptId: string,
    raw: PartialArtifactInput[],
  ): Promise<VerifiedPartialResult<P>> {
    if (!partitionId || !attemptId || raw.length !== 1 || sha256(raw[0].bytes) !== raw[0].sha256)
      throw new Error('Missing artifact or checksum mismatch');
    const data = this.parsePartial(JSON.parse(Buffer.from(raw[0].bytes).toString('utf8')));
    return { partitionId, attemptId, data, checksumSha256: digestJson(data) };
  }
  async aggregateResults(
    spec: LogicalWorkloadInput,
    partials: VerifiedPartialResult<P>[],
    opts?: { verifyChecksums?: boolean },
  ) {
    const { total } = this.domain(this.checked(spec));
    const seen = new Set<string>();
    let cursor = 0;
    const ordered = [...partials]
      .sort((a, b) => a.data.start - b.data.start)
      .map((part) => {
        const data = this.parsePartial(part.data);
        if (opts?.verifyChecksums !== false && digestJson(data) !== part.checksumSha256)
          throw new Error('Partial checksum mismatch');
        if (
          !part.partitionId ||
          !part.attemptId ||
          seen.has(part.partitionId) ||
          data.start !== cursor ||
          data.end <= data.start ||
          data.end > total
        )
          throw new Error('Duplicate, missing or overlapping partial');
        seen.add(part.partitionId);
        cursor = data.end;
        return data;
      });
    if (cursor !== total) throw new Error('Missing required partials');
    const output = await this.merge(spec, ordered);
    const bundle = { output, checksumSha256: digestJson(output) };
    const check = await this.verifyResult(spec, bundle);
    if (!check.verified) throw new Error(check.reason);
    return bundle;
  }
  async verifyResult(spec: LogicalWorkloadInput, bundle: AggregatedResultBundle<O>) {
    let checksumSha256 = '';
    try {
      checksumSha256 = digestJson(bundle.output);
      if (
        checksumSha256 === bundle.checksumSha256 &&
        (spec.expectedChecksumSha256 === undefined ||
          spec.expectedChecksumSha256 === checksumSha256) &&
        this.checkOutput(spec, bundle.output)
      )
        return { verified: true, reason: 'Output and SHA-256 verified', checksumSha256 };
    } catch {
      /* Malformed output fails verification. */
    }
    return { verified: false, reason: 'Output schema or checksum mismatch', checksumSha256 };
  }
  supportsRetry(spec: LogicalWorkloadInput) {
    return this.inspectWorkload(spec).capabilities.includes('restartable');
  }
  supportsCheckpoint(spec: LogicalWorkloadInput) {
    return this.inspectWorkload(spec).capabilities.includes('checkpointable');
  }
  supportsReplication(spec: LogicalWorkloadInput) {
    return this.inspectWorkload(spec).capabilities.includes('replicable');
  }
}
