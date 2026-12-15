// Author: RAUSHAN KUMAR CHAUDHARY
import {
  COMPUTE_CHECKPOINT_SUPPORT,
  COMPUTE_CONTRIBUTION_MODES,
  COMPUTE_DATA_LOCALITY_MODES,
  COMPUTE_DIAGNOSTIC_TEMPLATES,
  COMPUTE_DISTRIBUTION_STRATEGIES,
  COMPUTE_EXECUTION_RUNTIMES,
  COMPUTE_NETWORK_ACCESS_MODES,
  COMPUTE_PREEMPTION_BEHAVIORS,
  COMPUTE_PROTECTION_MODES,
  COMPUTE_SCHEDULING_MODES,
  COMPUTE_SIDE_EFFECT_MODES,
  COMPUTE_STATE_OWNERSHIP,
  COMPUTE_WINDOW_CLOSE_POLICIES,
  COMPUTE_WORKLOAD_CAPABILITIES,
  COMPUTE_WORKLOAD_CATEGORIES,
} from '@servix/types';
import { z } from 'zod';

const timeHhMm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).meta({ example: '22:00' });

export const computeScheduleWindowSchema = z.object({
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startTime: timeHhMm,
  endTime: timeHhMm,
});

export const updateComputePolicySchema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(COMPUTE_CONTRIBUTION_MODES).optional(),
  maxCpuMillicores: z.number().int().min(0).max(1_024_000).optional(),
  maxMemoryBytes: z.number().int().min(0).max(16 * 1024 ** 4).optional(),
  maxStorageBytes: z.number().int().min(0).max(1024 * 1024 ** 4).optional(),
  maxDiskReadBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  maxDiskWriteBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  maxPids: z.number().int().min(4).max(100_000).optional(),
  minCpuHeadroomPct: z.number().int().min(5).max(95).optional(),
  minAvailableMemoryBytes: z.number().int().min(64 * 1024 * 1024).max(16 * 1024 ** 4).optional(),
  minFreeStorageBytes: z.number().int().min(256 * 1024 * 1024).max(1024 * 1024 ** 4).optional(),
  maxConcurrentWorkloads: z.number().int().min(1).max(64).optional(),
  allowedWorkloadCategories: z.array(z.string().trim().min(1).max(64)).max(32).optional(),
  allowedRuntimes: z.array(z.enum(COMPUTE_EXECUTION_RUNTIMES)).min(1).max(4).optional(),
  approvedStoragePaths: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(256)
        .refine((p) => p.startsWith('/') && !p.includes('..') && p !== '/', {
          message: 'Storage path must be an absolute non-root path without traversal',
        }),
    )
    .max(16)
    .optional(),
  approvedGpuIds: z.array(z.string().trim().min(1).max(128)).max(16).optional(),
  gpuEnabled: z.boolean().optional(),
  maxGpuMemoryBytes: z.number().int().min(0).max(1024 * 1024 ** 3).optional(),
  scheduleTimezone: z.string().trim().min(1).max(64).optional(),
  scheduleWindows: z.array(computeScheduleWindowSchema).max(21).optional(),
  windowClosePolicy: z.enum(COMPUTE_WINDOW_CLOSE_POLICIES).optional(),
  protectionMode: z.enum(COMPUTE_PROTECTION_MODES).optional(),
  cpuPressureThresholdPct: z.number().min(1).max(100).optional(),
  memoryPressureThresholdPct: z.number().min(1).max(100).optional(),
  ioPressureThresholdPct: z.number().min(1).max(100).optional(),
  recoveryStabilizationSec: z.number().int().min(5).max(3600).optional(),
  criticalServices: z
    .array(z.string().trim().regex(/^[A-Za-z0-9_.@-]{1,128}$/).meta({ example: 'postgresql.service' }))
    .max(32)
    .optional(),
  allowImagePull: z.boolean().optional(),
  approvedRegistries: z
    .array(z.string().trim().regex(/^[a-z0-9][a-z0-9.-]{0,127}(?::\d{1,5})?$/i).meta({ example: 'docker.io' }))
    .max(32)
    .optional(),
  approvedImagePatterns: z
    .array(z.string().trim().regex(/^[a-z0-9][a-z0-9._:/-]{0,199}\*?$/i).meta({ example: 'library/alpine' }))
    .max(64)
    .optional(),
  maxImageCacheBytes: z.number().int().min(64 * 1024 * 1024).max(1024 * 1024 ** 3).optional(),
  maxConcurrentImagePulls: z.number().int().min(1).max(8).optional(),
  maxArtifactCacheBytes: z.number().int().min(64 * 1024 * 1024).max(1024 * 1024 ** 3).optional(),
  maxPeerTransferBps: z.number().int().min(1024 * 1024).max(10 * 1024 ** 3).nullable().optional(),
});
export type UpdateComputePolicyInput = z.infer<typeof updateComputePolicySchema>;

export const upsertComputePeerGrantSchema = z.object({
  enabled: z.boolean(),
  maxCpuMillicores: z.number().int().min(100).max(1_024_000).nullable().optional(),
  maxMemoryBytes: z.number().int().min(16 * 1024 * 1024).max(16 * 1024 ** 4).nullable().optional(),
  maxStorageBytes: z.number().int().min(16 * 1024 * 1024).max(1024 * 1024 ** 4).nullable().optional(),
  allowedWorkloadCategories: z.array(z.string().trim().min(1).max(64)).max(32).default(['diagnostic']),
  allowedRuntimes: z.array(z.enum(COMPUTE_EXECUTION_RUNTIMES)).min(1).max(4).default(['restricted_host']),
});
export type UpsertComputePeerGrantInput = z.infer<typeof upsertComputePeerGrantSchema>;

export const createComputeReservationSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128).meta({ example: 'resv-0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' }),
  workloadCategory: z.string().trim().min(1).max(64).default('diagnostic'),
  runtime: z.enum(COMPUTE_EXECUTION_RUNTIMES).default('restricted_host'),
  cpuMillicores: z.number().int().min(50).max(1_024_000),
  memoryBytes: z.number().int().min(16 * 1024 * 1024).max(16 * 1024 ** 4),
  storageBytes: z.number().int().min(0).max(1024 * 1024 ** 4).default(64 * 1024 * 1024),
  diskReadBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  diskWriteBps: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).nullable().optional(),
  pidsLimit: z.number().int().min(2).max(4096).default(32),
  gpuCount: z.number().int().min(0).max(16).default(0),
  gpuMemoryBytes: z.number().int().min(0).max(1024 * 1024 ** 3).default(0),
  leaseSeconds: z.number().int().min(10).max(600).default(120),
  expectedConfigRevision: z.number().int().min(1).optional(),
});
export type CreateComputeReservationInput = z.infer<typeof createComputeReservationSchema>;

export const renewComputeReservationSchema = z.object({
  leaseSeconds: z.number().int().min(10).max(600).default(120),
});
export type RenewComputeReservationInput = z.infer<typeof renewComputeReservationSchema>;

export const emergencyStopComputeSchema = z.object({
  reason: z.string().trim().min(3).max(500).default('Administrator triggered emergency stop'),
});
export type EmergencyStopComputeInput = z.infer<typeof emergencyStopComputeSchema>;

export const runComputeDiagnosticSchema = z.object({
  template: z.enum(COMPUTE_DIAGNOSTIC_TEMPLATES),
  destinationPeerId: z.string().uuid().optional(),
  runtime: z.enum(['restricted_host', 'docker']).default('restricted_host'),
  cpuMillicores: z.number().int().min(100).max(8000).default(500),
  memoryBytes: z.number().int().min(32 * 1024 * 1024).max(2 * 1024 ** 3).default(128 * 1024 * 1024),
  storageBytes: z.number().int().min(16 * 1024 * 1024).max(2 * 1024 ** 3).default(64 * 1024 * 1024),
  diskReadBps: z.number().int().min(1024 * 1024).max(500 * 1024 * 1024).nullable().optional(),
  diskWriteBps: z.number().int().min(1024 * 1024).max(500 * 1024 * 1024).nullable().optional(),
  pidsLimit: z.number().int().min(4).max(256).default(16),
  durationSec: z.number().int().min(2).max(60).default(8),
  confirmProductionExecution: z.boolean().default(false),
});
export type RunComputeDiagnosticInput = z.infer<typeof runComputeDiagnosticSchema>;

const sha256Hex = z.string().regex(/^[a-f0-9]{64}$/).meta({ example: 'a'.repeat(64) });
const imageDigestRegex = z.string().regex(/^sha256:[a-f0-9]{64}$/).meta({ example: 'sha256:' + 'a'.repeat(64) });
const safeRelPath = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .refine(
    (p) => !p.startsWith('/') && !p.includes('\\') && !p.includes('\0') && p.split('/').every((s) => s !== '' && s !== '.' && s !== '..'),
    { message: 'Relative path cannot be empty, absolute, or contain traversal segments' },
  )
  .meta({ example: 'inputs/data.json' });

export const computeWorkloadInputArtifactSchema = z.object({
  relativePath: safeRelPath,
  sha256: sha256Hex,
  sizeBytes: z.number().int().min(0).max(2 * 1024 ** 3).optional(),
  dataBase64: z.string().max(32 * 1024 * 1024).optional(),
  format: z.enum(['file', 'tar']).default('file'),
  transferMode: z.enum(['inline', 'stream', 'cached']).default('inline'),
});

export const computeWorkloadOutputDeclSchema = z.object({
  relativePath: safeRelPath,
  required: z.boolean().default(false),
  maxBytes: z.number().int().min(1).max(2 * 1024 ** 3).optional(),
});

export const submitComputeWorkloadSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(128).meta({ example: 'wl-0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' }).optional(),
  name: z.string().trim().min(1).max(160),
  category: z.enum(COMPUTE_WORKLOAD_CATEGORIES).default('general'),
  runtime: z.enum(COMPUTE_EXECUTION_RUNTIMES).default('docker'),
  image: z.string().trim().min(1).max(300).refine((img) => !img.includes(':latest') && !img.includes('..'), {
    message: 'Container image must be explicitly pinned and cannot use mutable :latest tags',
  }),
  imageDigest: imageDigestRegex,
  command: z.array(z.string().max(16384)).max(128).default([]),
  arguments: z.array(z.string().max(4096)).max(128).default([]),
  env: z.record(z.string().regex(/^[A-Z_][A-Z0-9_]{0,63}$/).meta({ example: 'BATCH_INDEX' }), z.string().max(8192)).optional(),
  secretNames: z.array(z.string().trim().min(1).max(128)).max(16).default([]),
  inputArtifacts: z.array(computeWorkloadInputArtifactSchema).max(64).default([]),
  outputDeclarations: z.array(computeWorkloadOutputDeclSchema).max(64).default([]),
  cpuMillicores: z.number().int().min(50).max(64_000).default(500),
  memoryBytes: z.number().int().min(16 * 1024 * 1024).max(64 * 1024 ** 3).default(128 * 1024 * 1024),
  storageBytes: z.number().int().min(1024 * 1024).max(10 * 1024 ** 3).default(16 * 1024 * 1024),
  diskReadBps: z.number().int().min(1024 * 1024).max(10 * 1024 ** 3).nullable().optional(),
  diskWriteBps: z.number().int().min(1024 * 1024).max(10 * 1024 ** 3).nullable().optional(),
  pidsLimit: z.number().int().min(2).max(4096).default(32),
  gpuCount: z.number().int().min(0).max(16).default(0),
  gpuMemoryBytes: z.number().int().min(0).max(1024 * 1024 ** 3).default(0),
  gpuVendor: z.string().trim().min(1).max(32).nullable().optional(),
  requiredArch: z.string().trim().min(1).max(32).nullable().optional(),
  maxDurationSec: z.number().int().min(2).max(86_400).default(120),
  priority: z.number().int().min(0).max(100).default(50),
  capabilities: z
    .array(z.enum(COMPUTE_WORKLOAD_CAPABILITIES))
    .min(1)
    .max(13)
    .default(['local_only', 'non_preemptible', 'stateful']),
  distributionStrategy: z.enum(COMPUTE_DISTRIBUTION_STRATEGIES).default('local_only'),
  networkAccess: z.enum(COMPUTE_NETWORK_ACCESS_MODES).default('none'),
  allowedDestinations: z.array(z.string().trim().min(1).max(128)).max(64).default([]),
  dependencyIds: z.array(z.string().uuid()).max(32).default([]),
  maxRetries: z.number().int().min(0).max(5).default(0),
  targetInstallationId: z.string().trim().min(1).max(128).nullable().optional(),
  workStealEligible: z.boolean().default(false),
  sideEffects: z.enum(COMPUTE_SIDE_EFFECT_MODES).default('unknown'),
  idempotent: z.boolean().default(false),
  duplicateExecutionTolerant: z.boolean().default(false),
  stateOwnership: z.enum(COMPUTE_STATE_OWNERSHIP).default('external_stateful'),
  checkpointSupport: z.enum(COMPUTE_CHECKPOINT_SUPPORT).default('none'),
  preemptionBehavior: z.enum(COMPUTE_PREEMPTION_BEHAVIORS).default('none'),
  dataLocality: z.enum(COMPUTE_DATA_LOCALITY_MODES).default('strict_local'),
});
export type SubmitComputeWorkloadInput = z.infer<typeof submitComputeWorkloadSchema>;

export const submitComputeBatchSchema = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.enum(COMPUTE_WORKLOAD_CATEGORIES).default('batch'),
  preserveOrder: z.boolean().default(false),
  tasks: z.array(submitComputeWorkloadSchema).min(1).max(500),
});
export type SubmitComputeBatchInput = z.infer<typeof submitComputeBatchSchema>;

export const toggleResourceSharingSchema = z.object({
  resourceSharingEnabled: z.boolean(),
  drainAction: z.enum(['drain', 'reclaim']).default('drain'),
});
export type ToggleResourceSharingInput = z.infer<typeof toggleResourceSharingSchema>;

export const updateComputeSchedulerConfigSchema = z.object({
  resourceSharingEnabled: z.boolean().optional(),
  drainAction: z.enum(['drain', 'reclaim']).optional(),
  mode: z.enum(COMPUTE_SCHEDULING_MODES).optional(),
  consumptionEnabled: z.boolean().optional(),
  assistanceEnabled: z.boolean().optional(),
  workStealingEnabled: z.boolean().optional(),
  partitioningEnabled: z.boolean().optional(),
  serviceReplicationEnabled: z.boolean().optional(),
  serviceLoadBalancingEnabled: z.boolean().optional(),
  migrationEnabled: z.boolean().optional(),
  automaticSchedulingEnabled: z.boolean().optional(),
  routingBackend: z.enum(['servix_l7_builtin', 'haproxy']).optional(),
  speculativeExecutionEnabled: z.boolean().optional(),
  maxPartitionsPerWorkload: z.number().int().min(1).max(256).optional(),
  minPartitionDurationMs: z.number().int().min(50).max(60_000).optional(),
  maxTransferOverheadPct: z.number().min(5).max(95).optional(),
  stragglerSlowdownRatio: z.number().min(1.2).max(20).optional(),
  allowedProviders: z.array(z.string().trim().min(1).max(128)).max(64).optional(),
  cpuOverloadThresholdPct: z.number().min(10).max(99).optional(),
  memoryOverloadThresholdMb: z.number().int().min(64).max(1_048_576).optional(),
  cpuPsiOverloadThreshold: z.number().min(1).max(100).optional(),
  memoryPsiOverloadThreshold: z.number().min(1).max(100).optional(),
  ioPsiOverloadThreshold: z.number().min(1).max(100).optional(),
  networkUtilizationThresholdPct: z.number().min(5).max(100).optional(),
  diskLatencyThresholdMs: z.number().min(1).max(10_000).optional(),
  minStorageFreePct: z.number().min(1).max(80).optional(),
  queueBacklogThreshold: z.number().int().min(1).max(1000).optional(),
  queueWaitThresholdSec: z.number().int().min(1).max(3600).optional(),
  sustainedSampleCount: z.number().int().min(1).max(20).optional(),
  cooldownSec: z.number().int().min(5).max(3600).optional(),
  recoveryHysteresisSec: z.number().int().min(5).max(3600).optional(),
  maxInboundPerPeer: z.number().int().min(1).max(64).optional(),
  minEstimatedBenefitMs: z.number().int().min(0).max(600_000).optional(),
  minEstimatedImprovementPct: z.number().min(0).max(95).optional(),
});
export type UpdateComputeSchedulerConfigInput = z.infer<typeof updateComputeSchedulerConfigSchema>;

export const peerSubmitWorkloadSchema = z.object({
  workloadId: z.string().uuid(),
  attemptId: z.string().uuid(),
  attemptNumber: z.number().int().min(1).max(100),
  reservationId: z.string().uuid(),
  originInstallationId: z.string().trim().min(1).max(128),
  hopCount: z.number().int().min(0).max(1).default(1),
  expectedConfigRevision: z.number().int().min(1).optional(),
  spec: submitComputeWorkloadSchema,
});
export type PeerSubmitWorkloadInput = z.infer<typeof peerSubmitWorkloadSchema>;

export const peerStealRequestSchema = z.object({
  requestingInstallationId: z.string().trim().min(1).max(128).optional(),
  maxTasks: z.number().int().min(1).max(10).default(1),
  availableCpuMillicores: z.number().int().min(50).max(1_024_000),
  availableMemoryBytes: z.number().int().min(16 * 1024 * 1024).max(16 * 1024 ** 4),
  availableStorageBytes: z.number().int().min(0).max(1024 * 1024 ** 4).optional(),
  arch: z.string().trim().min(1).max(32).optional(),
  supportedRuntimes: z.array(z.enum(COMPUTE_EXECUTION_RUNTIMES)).min(1),
  expectedConfigRevision: z.number().int().min(1).optional(),
});
export type PeerStealRequestInput = z.infer<typeof peerStealRequestSchema>;

// Phase 5 schemas: logical workload planning/splitting, service replication, controlled benchmarks

export const logicalWorkloadSpecSchema = z.object({
  name: z.string().trim().min(1).max(160),
  adapterId: z.string().trim().min(1).max(64).optional(),
  adapterVersion: z.string().trim().min(1).max(32).optional(),
  category: z.enum(COMPUTE_WORKLOAD_CATEGORIES).default('general'),
  operation: z.string().trim().min(1).max(64),
  input: z.record(z.string(), z.unknown()).default({}),
  image: z.string().trim().min(1).max(256).default('node:24-alpine'),
  imageDigest: imageDigestRegex.default('sha256:' + '0'.repeat(64)),
  capabilities: z.array(z.enum(COMPUTE_WORKLOAD_CAPABILITIES)).max(16).optional(),
  distributionStrategy: z.enum(COMPUTE_DISTRIBUTION_STRATEGIES).default('local_only'),
  sideEffects: z.enum(COMPUTE_SIDE_EFFECT_MODES).default('unknown'),
  idempotent: z.boolean().default(false),
  duplicateExecutionTolerant: z.boolean().default(false),
  stateOwnership: z.enum(COMPUTE_STATE_OWNERSHIP).default('external_stateful'),
  checkpointSupport: z.enum(COMPUTE_CHECKPOINT_SUPPORT).default('none'),
  preemptionBehavior: z.enum(COMPUTE_PREEMPTION_BEHAVIORS).default('none'),
  dataLocality: z.enum(COMPUTE_DATA_LOCALITY_MODES).default('strict_local'),
  networkSensitivity: z.enum(['low', 'high', 'unknown']).default('unknown'),
  cpuMillicores: z.number().int().min(100).max(64_000).default(1000),
  memoryBytes: z.number().int().min(32 * 1024 * 1024).max(16 * 1024 ** 4).default(128 * 1024 * 1024),
  storageBytes: z.number().int().min(1024 * 1024).max(100 * 1024 ** 3).default(32 * 1024 * 1024),
  maxDurationSec: z.number().int().min(5).max(86_400).default(120),
  perItemMs: z.number().min(0.1).max(600_000).optional(),
  inputBytes: z.number().int().min(0).max(10 * 1024 ** 3).optional(),
  expectedOutputBytes: z.number().int().min(0).max(10 * 1024 ** 3).optional(),
  expectedChecksumSha256: sha256Hex.optional(),
  maxPartitions: z.number().int().min(1).max(256).optional(),
  minPartitionSize: z.number().int().min(1).max(1_000_000).optional(),
  maxPartitionSize: z.number().int().min(1).max(1_000_000).optional(),
  executeSynchronously: z.boolean().default(false),
  waitForCompletion: z.boolean().default(false),
  verificationMode: z.enum(['distributed_isolated', 'local_reference_verification']).default('distributed_isolated'),
});
export type LogicalWorkloadSpecInput = z.infer<typeof logicalWorkloadSpecSchema>;

const healthPath = z
  .string()
  .trim()
  .regex(/^\/[A-Za-z0-9._~!$&'()*+,;=:@/-]*$/)
  .meta({ example: '/health' });

export const registerComputeServiceSchema = z.object({
  name: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/)
    .meta({ example: 'stateless-inference-api' }),
  description: z.string().trim().max(400).optional(),
  image: z.string().trim().min(1).max(256),
  imageDigest: imageDigestRegex,
  servicePort: z.number().int().min(80).max(65535),
  healthCheckPath: healthPath.default('/health'),
  command: z.array(z.string().max(4096)).max(64).default([]),
  arguments: z.array(z.string().max(4096)).max(64).default([]),
  env: z.record(z.string().regex(/^[A-Z_][A-Z0-9_]{0,63}$/).meta({ example: 'PORT' }), z.string().max(4096)).optional(),
  secretNames: z.array(z.string().trim().min(1).max(64)).max(16).default([]),
  cpuMillicores: z.number().int().min(100).max(32_000).default(500),
  memoryBytes: z.number().int().min(32 * 1024 * 1024).max(32 * 1024 ** 3).default(128 * 1024 * 1024),
  minReplicas: z.number().int().min(0).max(32).default(1),
  maxReplicas: z.number().int().min(1).max(64).default(4),
  targetLatencyMs: z.number().int().min(10).max(60_000).default(250),
  scaleOutCpuPct: z.number().min(20).max(99).default(75),
  scaleOutCooldownSec: z.number().int().min(5).max(3600).default(30),
  scaleInCooldownSec: z.number().int().min(10).max(3600).default(60),
  routingStrategy: z.enum(['local_preferred', 'weighted_health', 'lowest_latency']).default('local_preferred'),
  allowedDestinations: z.array(z.string().trim().min(1).max(128)).max(64).default([]),
  stateOwnership: z.enum(['shared_stateless']).default('shared_stateless'),
});
export type RegisterComputeServiceInput = z.infer<typeof registerComputeServiceSchema>;

export const updateComputeServiceSchema = z.object({
  enabled: z.boolean().optional(),
  minReplicas: z.number().int().min(0).max(32).optional(),
  maxReplicas: z.number().int().min(1).max(64).optional(),
  targetLatencyMs: z.number().int().min(10).max(60_000).optional(),
  scaleOutCpuPct: z.number().min(20).max(99).optional(),
  routingStrategy: z.enum(['local_preferred', 'weighted_health', 'lowest_latency']).optional(),
  allowedDestinations: z.array(z.string().trim().min(1).max(128)).max(64).optional(),
});
export type UpdateComputeServiceInput = z.infer<typeof updateComputeServiceSchema>;

export const scaleComputeServiceSchema = z.object({
  desiredRemoteReplicas: z.number().int().min(0).max(32).optional(),
  demandLatencyMs: z.number().min(0).max(120_000).optional(),
  demandCpuPct: z.number().min(0).max(100).optional(),
  requestBacklog: z.number().int().min(0).max(100_000).optional(),
  drainAction: z.enum(['drain', 'reclaim']).default('drain'),
});
export type ScaleComputeServiceInput = z.infer<typeof scaleComputeServiceSchema>;

export const runComputeBenchmarkSchema = z.object({
  suiteName: z.string().trim().min(1).max(80).default('dataset-transform-standard'),
  adapterId: z.enum(['image_processing', 'dataset_processing', 'media_processing', 'scientific_processing', 'file_processing']).default('dataset_processing'),
  operation: z.string().trim().min(1).max(64).default('sum'),
  itemCount: z.number().int().min(4).max(10_000).default(64),
  compareMode: z.enum(['local_only', 'distributed', 'both']).default('both'),
});
export type RunComputeBenchmarkInput = z.infer<typeof runComputeBenchmarkSchema>;

export const planComputeMigrationSchema = z.object({
  targetKind: z.enum(['workload', 'service', 'container', 'kvm_vm']),
  targetId: z.string().trim().min(1).max(160),
  destinationPeerId: z.string().uuid(),
  strategy: z.enum(['restart_relocation', 'checkpoint_relocation', 'stopped_container_relocation', 'kvm_vm_migration']).default('restart_relocation'),
  live: z.boolean().default(false),
  stopSourceAfterSuccess: z.boolean().default(true),
  expectedConfigRevision: z.number().int().min(1).optional(),
});
export type PlanComputeMigrationInput = z.infer<typeof planComputeMigrationSchema>;
