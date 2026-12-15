// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeWorkloadCapability,
  ComputeSideEffectMode,
  ComputeStateOwnership,
  ComputeDataLocalityMode,
} from '@servix/types';
import type {
  PartitionPlanRequest,
  PlannedPartitionSpec,
  PartitionGenerationResult,
} from '../planner/partition-engine.js';
export type {
  PartitionPlanRequest,
  PlannedPartitionSpec,
  PartitionGenerationResult,
} from '../planner/partition-engine.js';

export type ApplicationCapability =
  | ComputeWorkloadCapability
  | 'idempotent'
  | 'shared_resource_dependent'
  | 'network_latency_sensitive'
  | 'data_locality_sensitive';

export interface ExecutionSemantics {
  sideEffects?: ComputeSideEffectMode | 'external_non_idempotent';
  duplicateExecutionTolerant?: boolean;
  idempotent?: boolean;
  stateOwnership?: ComputeStateOwnership | 'local_host_state';
  dataLocality?: ComputeDataLocalityMode;
  networkSensitivity?: 'low' | 'high' | 'unknown';
  resultOrdering?: 'input' | 'sorted' | 'unordered';
  outputFormat?: string;
  requiredHardware?: readonly string[];
}
export interface LogicalWorkloadInput extends ExecutionSemantics {
  adapterId?: string;
  adapterVersion?: string;
  category?: string;
  operation?: string;
  input?: Record<string, unknown>;
  capabilities?: readonly ApplicationCapability[];
  distributionStrategy?: string;
  cpuMillicores?: number;
  memoryBytes?: number;
  storageBytes?: number;
  maxDurationSec?: number;
  inputBytes?: number;
  expectedOutputBytes?: number;
  perItemMs?: number;
  expectedChecksumSha256?: string;
}
export interface AdapterInspectionResult {
  adapterId?: string;
  version?: string;
  compatible: boolean;
  capabilities: ApplicationCapability[];
  reasons: string[];
  unitCount: number;
}
export interface PartialArtifactInput {
  bytes: Uint8Array;
  sha256: string;
}
export interface VerifiedPartialResult<T> {
  partitionId: string;
  attemptId: string;
  data: T;
  checksumSha256: string;
}
export interface AggregatedResultBundle<T> {
  output: T;
  checksumSha256: string;
}
export interface NodeProfile {
  effectiveCpuMillicores: number;
  arch: string;
  speedFactor?: number;
}
export interface ComputeApplicationAdapter<
  TInput = Record<string, unknown>,
  TPartial = Record<string, unknown>,
  TOutput = Record<string, unknown>,
> {
  readonly adapterId: string;
  readonly version: string;
  readonly supportedCategories: readonly string[];
  readonly supportedOperations: readonly string[];
  readonly capabilityDefaults: readonly ApplicationCapability[];
  countUnits?(spec: LogicalWorkloadInput): number;
  parseInput?(spec: LogicalWorkloadInput): TInput;
  inspectWorkload(spec: LogicalWorkloadInput): AdapterInspectionResult;
  validateCompatibility(spec: LogicalWorkloadInput): { compatible: boolean; reasons: string[] };
  estimateResources(
    spec: LogicalWorkloadInput,
    partitionCount?: number,
  ): { cpuMillicores: number; memoryBytes: number; storageBytes: number; maxDurationSec: number };
  estimateExecutionTime(
    spec: LogicalWorkloadInput,
    nodeProfile: NodeProfile,
    partitionWeight?: number,
  ): { estimatedMs: number; perItemMs: number };
  estimateTransferRequirements(
    spec: LogicalWorkloadInput,
    partition?: PlannedPartitionSpec,
  ): { inputBytes: number; expectedOutputBytes: number; cacheableDigests: string[] };
  createPartitions(
    spec: LogicalWorkloadInput,
    plan: PartitionPlanRequest,
  ): PartitionGenerationResult;
  validatePartitions(
    spec: LogicalWorkloadInput,
    partitions: PlannedPartitionSpec[],
  ): { valid: boolean; errors: string[]; gaps: string[]; overlaps: string[] };
  prepareExecution(
    partition: PlannedPartitionSpec,
    ctx: { workspaceDir?: string },
  ): Promise<{
    command: string[];
    args: unknown[];
    env: Record<string, string>;
    outputDeclarations: Array<{
      relativePath: string;
      format: 'file' | 'json' | 'directory';
      maxBytes: number;
    }>;
  }>;
  collectPartialResults(
    partitionId: string,
    attemptId: string,
    rawArtifacts: PartialArtifactInput[],
  ): Promise<VerifiedPartialResult<TPartial>>;
  aggregateResults(
    spec: LogicalWorkloadInput,
    partials: VerifiedPartialResult<TPartial>[],
    opts?: { verifyChecksums?: boolean },
  ): Promise<AggregatedResultBundle<TOutput>>;
  verifyResult(
    spec: LogicalWorkloadInput,
    aggregated: AggregatedResultBundle<TOutput>,
  ): Promise<{ verified: boolean; reason: string; checksumSha256: string }>;
  supportsRetry(spec: LogicalWorkloadInput): boolean;
  supportsCheckpoint(spec: LogicalWorkloadInput): boolean;
  supportsReplication(spec: LogicalWorkloadInput): boolean;
}
