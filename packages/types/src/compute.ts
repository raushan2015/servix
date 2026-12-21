// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectRoleLabel } from './connect.js';

export const COMPUTE_PROTOCOL_VERSION = '2.0' as const;
export const COMPUTE_SUPPORTED_PROTOCOL_VERSIONS = ['1.0', '2.0'] as const;

export const COMPUTE_CONTRIBUTION_MODES = ['disabled', 'fixed', 'dynamic', 'scheduled'] as const;
export type ComputeContributionMode = (typeof COMPUTE_CONTRIBUTION_MODES)[number];

export const COMPUTE_PROTECTION_MODES = ['conservative', 'balanced', 'aggressive'] as const;
export type ComputeProtectionMode = (typeof COMPUTE_PROTECTION_MODES)[number];

export const COMPUTE_WINDOW_CLOSE_POLICIES = ['drain', 'reclaim'] as const;
export type ComputeWindowClosePolicy = (typeof COMPUTE_WINDOW_CLOSE_POLICIES)[number];

export const COMPUTE_PROTECTION_STATES = [
  'disabled',
  'normal',
  'restricted',
  'throttling',
  'critical',
  'emergency_stop',
  'recovering',
] as const;
export type ComputeProtectionState = (typeof COMPUTE_PROTECTION_STATES)[number];

export const COMPUTE_EXECUTION_RUNTIMES = ['restricted_host', 'docker', 'kvm_libvirt'] as const;
export type ComputeExecutionRuntime = (typeof COMPUTE_EXECUTION_RUNTIMES)[number];

export const COMPUTE_RESERVATION_STATES = [
  'requested',
  'accepted',
  'rejected',
  'active',
  'released',
  'expired',
  'revoked',
  'reconciling',
] as const;
export type ComputeReservationState = (typeof COMPUTE_RESERVATION_STATES)[number];

export const COMPUTE_ALLOCATION_STATES = [
  'preparing',
  'running',
  'stopping',
  'completed',
  'failed',
  'terminated',
  'reconciling',
  'cleaned',
] as const;
export type ComputeAllocationState = (typeof COMPUTE_ALLOCATION_STATES)[number];

export const COMPUTE_CLEANUP_STATUSES = ['pending', 'verified', 'partial', 'failed'] as const;
export type ComputeCleanupStatus = (typeof COMPUTE_CLEANUP_STATUSES)[number];

export const COMPUTE_DIAGNOSTIC_TEMPLATES = [
  'cpu_quota_verify',
  'memory_limit_verify',
  'disk_io_verify',
  'pids_limit_verify',
  'reservation_contention_verify',
  'dynamic_throttle_verify',
  'emergency_stop_verify',
  'cleanup_verify',
] as const;
export type ComputeDiagnosticTemplate = (typeof COMPUTE_DIAGNOSTIC_TEMPLATES)[number];

export const COMPUTE_ELIGIBILITY_REASONS = [
  'CONTRIBUTION_DISABLED',
  'EMERGENCY_STOP_ACTIVE',
  'NODE_OFFLINE',
  'TELEMETRY_STALE',
  'TELEMETRY_UNAVAILABLE',
  'PEER_NOT_AUTHORIZED',
  'UNSUPPORTED_ENFORCEMENT',
  'CRITICAL_PRESSURE',
  'CRITICAL_SERVICE_UNHEALTHY',
  'SCHEDULE_INACTIVE',
  'PROTECTION_CRITICAL',
  'PROTECTION_RESTRICTED',
  'MAX_WORKLOADS_REACHED',
  'ENFORCEMENT_NOT_VERIFIED',
  'INSUFFICIENT_CPU',
  'INSUFFICIENT_MEMORY',
  'INSUFFICIENT_STORAGE',
] as const;
export type ComputeEligibilityReasonCode = (typeof COMPUTE_ELIGIBILITY_REASONS)[number];

export interface ComputeCpuInventory {
  manufacturer: string | null;
  model: string;
  arch: string;
  physicalCores: number;
  logicalProcessors: number;
  /** Effective schedulable CPU capacity in millicores (1000 = 1 logical CPU-equivalent). */
  effectiveMillicores: number;
  existingQuotaMillicores: number | null;
  existingAffinityCpus: string | null;
  utilizationPct: number | null;
  sharedUsageMillicores: number;
  nonSharedDemandMillicores: number | null;
  loadAverage: [number, number, number] | null;
  temperatureC: number | null;
  frequencyMhz: number | null;
  runnableTasks?: number | null;
  psiSomeAvg10: number | null;
  psiFullAvg10: number | null;
}

export interface ComputeIoInventory {
  psiSomeAvg10: number | null;
  psiFullAvg10: number | null;
  readBps: number | null;
  writeBps: number | null;
  busyPct: number | null;
  awaitMs: number | null;
}

export interface ComputeMemoryInventory {
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  existingLimitBytes: number | null;
  swapTotalBytes: number;
  swapUsedBytes: number;
  sharedUsageBytes: number;
  psiSomeAvg10: number | null;
  psiFullAvg10: number | null;
  reclaimEventsCount: number | null;
}

export interface ComputeStoragePoolInventory {
  id: string;
  mountPoint: string;
  device: string;
  fsId: string;
  fsType: string;
  diskKind: 'nvme' | 'ssd' | 'hdd' | 'usb' | 'other';
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  sharedUsageBytes: number;
  readBps: number | null;
  writeBps: number | null;
  quotaSupported: boolean;
  quotaMechanism: string | null;
  approved: boolean;
}

export interface ComputeGpuInventory {
  index: number;
  deviceId: string;
  vendor: string;
  model: string;
  memoryTotalBytes: number | null;
  memoryUsedBytes: number | null;
  utilizationPct: number | null;
  driverAvailable: boolean;
  runtimeSupported: boolean;
  adminEligible: boolean;
}

export interface ComputeNetworkInventory {
  iface: string | null;
  linkSpeedMbps: number | null;
  rxBps: number | null;
  txBps: number | null;
  utilizationPct: number | null;
  bandwidthEnforcementSupported: boolean;
}

export interface ComputeEnforcementCapabilities {
  cgroupsVersion: 'v2' | 'v1' | 'hybrid' | 'none';
  systemdAvailable: boolean;
  systemdVersion: string | null;
  cgroupHierarchy: 'systemd_slice' | 'cgroupfs_v2' | 'unsupported';
  sliceName: string | null;
  delegatedControllers: string[];
  cpuQuotaSupported: boolean;
  cpuWeightSupported: boolean;
  cpusetSupported: boolean;
  memoryMaxSupported: boolean;
  memoryHighSupported: boolean;
  memorySwapMaxSupported: boolean;
  ioMaxSupported: boolean;
  pidsMaxSupported: boolean;
  psiSupported: boolean;
  storageQuotaSupported: boolean;
  networkBandwidthSupported: boolean;
  restrictedHostSupported: boolean;
  dockerAvailable: boolean;
  dockerCgroupDriver: string | null;
  dockerIsolationSupported: boolean;
  kvmAvailable: boolean;
  libvirtAvailable: boolean;
  incusAvailable: boolean;
  criuAvailable?: boolean;
  haproxyAvailable?: boolean;
  unsupportedReasons: string[];
}

export interface ComputeNodeHardwareInventory {
  collectedAt: string;
  staleAfterSec: number;
  osName: string;
  kernelVersion: string;
  arch: string;
  servixVersion: string;
  computeProtocolVersion: string;
  cpu: ComputeCpuInventory;
  memory: ComputeMemoryInventory;
  storagePools: ComputeStoragePoolInventory[];
  gpus: ComputeGpuInventory[];
  io?: ComputeIoInventory;
  network: ComputeNetworkInventory;
  capabilities: ComputeEnforcementCapabilities;
  telemetryComplete: boolean;
  missingMetrics: string[];
}

export interface ComputeScheduleWindow {
  /** 0 = Sunday .. 6 = Saturday */
  daysOfWeek: number[];
  /** HH:mm in destination server timezone */
  startTime: string;
  /** HH:mm in destination server timezone */
  endTime: string;
}

export interface ComputeAppliedEnforcementStatus {
  appliedRevision: number;
  verified: boolean;
  appliedAt: string | null;
  hierarchyPath: string | null;
  cpuQuotaMillicores: number | null;
  cpuWeight: number | null;
  memoryHighBytes: number | null;
  memoryMaxBytes: number | null;
  memorySwapMaxBytes: number | null;
  diskReadBps: number | null;
  diskWriteBps: number | null;
  pidsMax: number | null;
  unsupportedControls: string[];
  error: string | null;
}

export interface ComputeContributionPolicyView {
  id: string;
  installationId: string;
  enabled: boolean;
  mode: ComputeContributionMode;
  maxCpuMillicores: number;
  maxMemoryBytes: number;
  maxStorageBytes: number;
  maxDiskReadBps: number | null;
  maxDiskWriteBps: number | null;
  maxPids: number;
  minCpuHeadroomPct: number;
  minAvailableMemoryBytes: number;
  minFreeStorageBytes: number;
  maxConcurrentWorkloads: number;
  allowedWorkloadCategories: string[];
  allowedRuntimes: ComputeExecutionRuntime[];
  approvedStoragePaths: string[];
  approvedGpuIds: string[];
  gpuEnabled?: boolean;
  maxGpuMemoryBytes?: number;
  scheduleTimezone: string;
  scheduleWindows: ComputeScheduleWindow[];
  windowClosePolicy: ComputeWindowClosePolicy;
  protectionMode: ComputeProtectionMode;
  cpuPressureThresholdPct: number;
  memoryPressureThresholdPct: number;
  ioPressureThresholdPct: number;
  recoveryStabilizationSec: number;
  criticalServices: string[];
  allowImagePull?: boolean;
  approvedRegistries?: string[];
  approvedImagePatterns?: string[];
  maxImageCacheBytes?: number;
  maxConcurrentImagePulls?: number;
  maxArtifactCacheBytes?: number;
  maxPeerTransferBps?: number | null;
  emergencyStopActive: boolean;
  emergencyStopReason: string | null;
  emergencyStopAt: string | null;
  emergencyStopByUserId: string | null;
  policyRevision: number;
  lastAppliedRevision: number;
  lastModifiedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
  enforcementStatus: ComputeAppliedEnforcementStatus;
}

export interface ComputePeerGrantView {
  id: string;
  peerId: string;
  peerInstallationId: string;
  peerDisplayName: string;
  enabled: boolean;
  maxCpuMillicores: number | null;
  maxMemoryBytes: number | null;
  maxStorageBytes: number | null;
  allowedWorkloadCategories: string[];
  allowedRuntimes: ComputeExecutionRuntime[];
  grantedByUserId: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComputeCapacityBreakdown {
  physicalCpuMillicores: number;
  effectiveCpuMillicores: number;
  nonSharedCpuDemandMillicores: number | null;
  sharedCpuUsageMillicores: number;
  reservedCpuHeadroomMillicores: number;
  maxContributedCpuMillicores: number;
  committedCpuMillicores: number;
  pendingReservedCpuMillicores: number;
  eligibleCpuMillicores: number;
  enforceableCpuMillicores: number;

  totalMemoryBytes: number;
  availableMemoryBytes: number;
  sharedMemoryUsageBytes: number;
  minAvailableMemoryReserveBytes: number;
  maxContributedMemoryBytes: number;
  committedMemoryBytes: number;
  pendingReservedMemoryBytes: number;
  eligibleMemoryBytes: number;
  enforceableMemoryBytes: number;

  approvedStorageTotalBytes: number;
  approvedStorageAvailableBytes: number;
  sharedStorageUsageBytes: number;
  minFreeStorageReserveBytes: number;
  maxContributedStorageBytes: number;
  committedStorageBytes: number;
  pendingReservedStorageBytes: number;
  eligibleStorageBytes: number;

  activeWorkloadsCount: number;
  maxConcurrentWorkloads: number;
  eligibleGpuCount?: number;
  eligibleGpuMemoryBytes?: number;
  eligible: boolean;
  reasonCodes: ComputeEligibilityReasonCode[];
}

export interface ComputeCapacityAdvertisement {
  installationId: string;
  serverName: string;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  computeProtocolVersion: string;
  snapshotSequence: number;
  snapshotTimestamp: string;
  ttlSec: number;
  policyRevision: number;
  contributionEnabled: boolean;
  contributionMode: ComputeContributionMode;
  protectionState: ComputeProtectionState;
  inventory: ComputeNodeHardwareInventory;
  capacity: ComputeCapacityBreakdown;
  supportedRuntimes: ComputeExecutionRuntime[];
  enforcementCapabilities: ComputeEnforcementCapabilities;
  reasonCodes: ComputeEligibilityReasonCode[];
  cooperationStatus?: {
    overloaded: boolean;
    overloadDimensions: ComputeOverloadDimension[];
    stealableQueuedCount: number;
    oldestQueueWaitSec: number;
  };
}

export interface ComputeNodeSummary {
  installationId: string;
  peerId: string | null;
  isLocal: boolean;
  serverName: string;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  connectionState: 'local' | 'online' | 'offline' | 'stale' | 'unauthorized';
  contributionEnabled: boolean;
  contributionMode: ComputeContributionMode;
  protectionState: ComputeProtectionState;
  policyRevision: number;
  snapshotSequence: number;
  lastUpdatedAt: string | null;
  stale: boolean;
  inventory: ComputeNodeHardwareInventory | null;
  capacity: ComputeCapacityBreakdown | null;
  enforcementSupported: boolean;
  reasonCodes: ComputeEligibilityReasonCode[];
}

export interface ComputeAggregatePoolView {
  generatedAt: string;
  localInstallationId: string;
  totalPhysicalCpuMillicores: number;
  totalEffectiveCpuMillicores: number;
  totalInstalledMemoryBytes: number;
  totalApprovedStorageBytes: number;
  totalGpus: number;
  weightedCpuUtilizationPct: number | null;
  weightedMemoryUtilizationPct: number | null;
  totalContributedCpuMillicores: number;
  totalContributedMemoryBytes: number;
  totalContributedStorageBytes: number;
  totalEligibleCpuMillicores: number;
  totalEligibleMemoryBytes: number;
  totalEligibleStorageBytes: number;
  totalReservedCpuMillicores: number;
  totalReservedMemoryBytes: number;
  totalReservedStorageBytes: number;
  totalActiveSharedCpuMillicores: number;
  totalActiveSharedMemoryBytes: number;
  onlineNodeCount: number;
  contributingNodeCount: number;
  restrictedNodeCount: number;
  protectedNodeCount: number;
  unavailableNodeCount: number;
  nodes: ComputeNodeSummary[];
}

export interface ComputeReservationView {
  /** Display only. Installation IDs remain authoritative for access and accounting. */
  route?: { requesterRole: ConnectRoleLabel; destinationRole: ConnectRoleLabel; inferred: boolean };
  /** A finished CI reservation alone cannot establish the GitHub job result. */
  completion?: 'job' | 'reservation';
  id: string;
  idempotencyKey: string;
  requestingInstallationId: string;
  requestingServerName: string | null;
  destinationInstallationId: string;
  destinationServerName: string | null;
  workloadCategory: string;
  runtime: ComputeExecutionRuntime;
  cpuMillicores: number;
  memoryBytes: number;
  storageBytes: number;
  diskReadBps: number | null;
  diskWriteBps: number | null;
  pidsLimit: number;
  gpuCount?: number;
  gpuMemoryBytes?: number;
  allocatedGpuIndices?: number[];
  policyRevision: number;
  state: ComputeReservationState;
  rejectionReason: string | null;
  revokedReason: string | null;
  expiresAt: string;
  renewedAt: string | null;
  releasedAt: string | null;
  createdAt: string;
  updatedAt: string;
  allocation: ComputeAllocationView | null;
}

export interface ComputeAllocationView {
  id: string;
  reservationId: string;
  installationId: string;
  runtime: ComputeExecutionRuntime;
  workloadCategory: string;
  cgroupPath: string | null;
  systemdUnit: string | null;
  containerId: string | null;
  tempDir: string | null;
  executionIdentity: string | null;
  appliedCpuMillicores: number | null;
  appliedMemoryMaxBytes: number | null;
  appliedMemoryHighBytes: number | null;
  appliedDiskReadBps: number | null;
  appliedDiskWriteBps: number | null;
  appliedPidsMax: number | null;
  measuredCpuUsageUsec: number | null;
  measuredCpuThrottledUsec: number | null;
  measuredMemoryCurrentBytes: number | null;
  measuredMemoryPeakBytes: number | null;
  measuredPidsCurrent: number | null;
  oomKillCount: number;
  state: ComputeAllocationState;
  cleanupStatus: ComputeCleanupStatus;
  cleanupDetail: string | null;
  startedAt: string;
  endedAt: string | null;
  cleanedUpAt: string | null;
}

export interface ComputeProtectionStatusView {
  installationId: string;
  state: ComputeProtectionState;
  evaluatedAt: string;
  hostAgentReachable: boolean;
  autonomousMode: boolean;
  productionCpuPct: number | null;
  sharedCpuMillicores: number;
  currentSharedCpuBudgetMillicores: number;
  productionMemoryAvailableBytes: number | null;
  sharedMemoryCurrentBytes: number;
  currentSharedMemoryBudgetBytes: number;
  cpuPressureAvg10: number | null;
  memoryPressureAvg10: number | null;
  ioPressureAvg10: number | null;
  criticalServicesHealthy: boolean;
  unhealthyServices: string[];
  activeDiagnosticCount: number;
  activeWorkloadCount?: number;
  throttleActive: boolean;
  emergencyStopActive: boolean;
  recoveringUntil: string | null;
  oomEventsObserved: number;
  recentEvents: ComputeProtectionEventView[];
}

export interface ComputeProtectionEventView {
  id: string;
  installationId: string;
  kind: string;
  previousState: ComputeProtectionState | null;
  nextState: ComputeProtectionState | null;
  detail: string;
  metrics: Record<string, unknown> | null;
  reservationId: string | null;
  allocationId: string | null;
  actorUserId: string | null;
  correlationId: string | null;
  createdAt: string;
}

export interface ComputeDiagnosticRunView {
  id: string;
  template: ComputeDiagnosticTemplate;
  description: string;
  destinationInstallationId: string;
  destinationServerName: string | null;
  runtime: ComputeExecutionRuntime;
  requestedCpuMillicores: number;
  requestedMemoryBytes: number;
  requestedStorageBytes: number;
  requestedDiskReadBps: number | null;
  requestedDiskWriteBps: number | null;
  requestedPidsLimit: number;
  maxDurationSec: number;
  reservationId: string | null;
  allocationId: string | null;
  status: 'queued' | 'running' | 'passed' | 'failed' | 'cancelled' | 'terminated';
  expectedBehavior: string;
  measurements: Record<string, unknown> | null;
  cleanupStatus: ComputeCleanupStatus;
  logs: string[];
  errorMessage: string | null;
  initiatedByUserId: string | null;
  startedAt: string;
  completedAt: string | null;
}

// ── Phase 4: General-Purpose Cooperative Execution & Automatic Scheduling ──

export const COMPUTE_WORKLOAD_CATEGORIES = [
  'general',
  'batch',
  'data_processing',
  'image_processing',
  'video_encoding',
  'scientific',
  'application_task',
  'ai_inference',
  'containerized',
  'compilation',
  'testing',
  'diagnostic',
] as const;
export type ComputeWorkloadCategory = (typeof COMPUTE_WORKLOAD_CATEGORIES)[number];

export const COMPUTE_WORKLOAD_CAPABILITIES = [
  'local_only',
  'remotely_executable',
  'independently_executable',
  'partitionable',
  'parallelizable',
  'replicable',
  'restartable',
  'checkpointable',
  'migratable',
  'stateful',
  'stateless',
  'preemptible',
  'non_preemptible',
] as const;
export type ComputeWorkloadCapability = (typeof COMPUTE_WORKLOAD_CAPABILITIES)[number];

export const COMPUTE_DISTRIBUTION_STRATEGIES = [
  'local_only',
  'offload_single',
  'parallel_batch',
  'work_steal_eligible',
  'replicated',
] as const;
export type ComputeDistributionStrategy = (typeof COMPUTE_DISTRIBUTION_STRATEGIES)[number];

export const COMPUTE_WORKLOAD_STATES = [
  'submitted',
  'validating',
  'queued',
  'scheduling',
  'reserving',
  'transferring',
  'preparing',
  'running',
  'collecting_results',
  'completed',
  'failed',
  'cancel_requested',
  'cancelled',
  'preempted',
  'retrying',
  'reconciling',
  'outcome_unknown',
] as const;
export type ComputeWorkloadState = (typeof COMPUTE_WORKLOAD_STATES)[number];

export const COMPUTE_OVERLOAD_STATES = [
  'normal',
  'elevated_demand',
  'overloaded',
  'requesting_assistance',
  'receiving_assistance',
  'recovering',
] as const;
export type ComputeOverloadState = (typeof COMPUTE_OVERLOAD_STATES)[number];

export const COMPUTE_SCHEDULING_MODES = [
  'disabled',
  'manual',
  'automatic_assistance',
  'balanced_execution',
  'local_preferred',
] as const;
export type ComputeSchedulingMode = (typeof COMPUTE_SCHEDULING_MODES)[number];

export const COMPUTE_NETWORK_ACCESS_MODES = ['none', 'restricted_egress'] as const;
export type ComputeNetworkAccessMode = (typeof COMPUTE_NETWORK_ACCESS_MODES)[number];

export const COMPUTE_SIDE_EFFECT_MODES = ['unknown', 'none', 'idempotent', 'external_state'] as const;
export type ComputeSideEffectMode = (typeof COMPUTE_SIDE_EFFECT_MODES)[number];

export const COMPUTE_PREEMPTION_BEHAVIORS = ['none', 'graceful_only', 'terminate_and_retry', 'checkpoint_restart'] as const;
export type ComputePreemptionBehavior = (typeof COMPUTE_PREEMPTION_BEHAVIORS)[number];

export const COMPUTE_CHECKPOINT_SUPPORT = ['none', 'filesystem', 'application'] as const;
export type ComputeCheckpointSupport = (typeof COMPUTE_CHECKPOINT_SUPPORT)[number];

export const COMPUTE_STATE_OWNERSHIP = ['shared_stateless', 'origin_owned', 'external_stateful'] as const;
export type ComputeStateOwnership = (typeof COMPUTE_STATE_OWNERSHIP)[number];

export const COMPUTE_DATA_LOCALITY_MODES = ['any', 'prefer_local', 'strict_local'] as const;
export type ComputeDataLocalityMode = (typeof COMPUTE_DATA_LOCALITY_MODES)[number];

export const COMPUTE_OVERLOAD_DIMENSIONS = [
  'cpu',
  'memory',
  'io',
  'storage',
  'queue',
  'network',
  'service_health',
] as const;
export type ComputeOverloadDimension = (typeof COMPUTE_OVERLOAD_DIMENSIONS)[number];

export interface ComputeWorkloadInputArtifactSpec {
  relativePath: string;
  sha256: string;
  sizeBytes?: number;
  dataBase64?: string;
  format?: 'file' | 'tar';
  transferMode?: 'inline' | 'stream' | 'cached';
}

export interface ComputeWorkloadOutputDeclaration {
  relativePath: string;
  required?: boolean;
  maxBytes?: number;
}

export interface ComputeWorkloadOutputArtifactView {
  relativePath: string;
  sha256: string;
  sizeBytes: number;
  dataBase64?: string;
  storageRef?: string | null;
}

export interface ComputeArtifactProgressView {
  id: string;
  direction: 'input' | 'output';
  relativePath: string;
  sha256: string;
  sizeBytes: number;
  transferMode: 'inline' | 'stream' | 'cached';
  transferStatus: string;
  bytesTransferred: number;
}

export interface ComputeImagePullStatusView {
  imageRef: string;
  repository: string;
  digest: string;
  state: 'pulling' | 'verifying' | 'ready' | 'failed' | 'cancelled';
  source: 'preloaded' | 'pulled';
  bytesDownloaded: number;
  sizeBytes: number | null;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
  waiters: number;
}

export interface ComputeWorkloadAttemptView {
  id: string;
  workloadId: string;
  attemptNumber: number;
  executionInstallationId: string;
  executionServerName: string | null;
  peerId: string | null;
  reservationId: string | null;
  allocationId: string | null;
  state: string;
  outcomeCertainty: 'known' | 'unknown';
  fenced: boolean;
  cleanupStatus: ComputeCleanupStatus;
  exitCode: number | null;
  logs: string | null;
  outputManifest: ComputeWorkloadOutputArtifactView[];
  resourceUsage: Record<string, unknown> | null;
  failureReason: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export interface ComputeWorkloadView {
  id: string;
  originInstallationId: string;
  originServerName: string | null;
  executionInstallationId: string | null;
  executionServerName: string | null;
  batchId: string | null;
  ownerUserId: string;
  idempotencyKey: string;
  name: string;
  category: ComputeWorkloadCategory;
  runtime: ComputeExecutionRuntime;
  image: string;
  imageDigest: string;
  command: string[];
  arguments: string[];
  inputArtifacts: ComputeWorkloadInputArtifactSpec[];
  outputDeclarations: ComputeWorkloadOutputDeclaration[];
  cpuMillicores: number;
  memoryBytes: number;
  storageBytes: number;
  diskReadBps: number | null;
  diskWriteBps: number | null;
  pidsLimit: number;
  gpuCount?: number;
  gpuMemoryBytes?: number;
  gpuVendor?: string | null;
  requiredArch: string | null;
  maxDurationSec: number;
  priority: number;
  capabilities: ComputeWorkloadCapability[];
  distributionStrategy: ComputeDistributionStrategy;
  networkAccess: ComputeNetworkAccessMode;
  allowedDestinations: string[];
  dependencyIds: string[];
  maxRetries: number;
  retryCount: number;
  state: ComputeWorkloadState;
  failureReason: string | null;
  workStealEligible: boolean;
  hopCount: number;
  allowForwarding: boolean;
  sideEffects?: ComputeSideEffectMode;
  idempotent?: boolean;
  duplicateExecutionTolerant?: boolean;
  stateOwnership?: ComputeStateOwnership;
  checkpointSupport?: ComputeCheckpointSupport;
  preemptionBehavior?: ComputePreemptionBehavior;
  dataLocality?: ComputeDataLocalityMode;
  claimVersion?: number;
  activeAttemptId?: string | null;
  secretNames: string[];
  outputManifest: ComputeWorkloadOutputArtifactView[];
  resultSummary: Record<string, unknown> | null;
  logsTail: string | null;
  queuedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  attempts?: ComputeWorkloadAttemptView[];
  artifacts?: ComputeArtifactProgressView[];
  allocation?: ComputeAllocationView | null;
}

export interface ComputeWorkloadBatchView {
  id: string;
  originInstallationId: string;
  ownerUserId: string;
  name: string;
  category: ComputeWorkloadCategory;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  cancelledTasks: number;
  runningTasks: number;
  queuedTasks: number;
  localTasks: number;
  remoteTasks: number;
  preserveOrder: boolean;
  status: 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';
  manifestSummary: Record<string, unknown> | null;
  createdAt: string;
  completedAt: string | null;
  updatedAt: string;
}

export type ComputePeerConnectionClass = 'loopback' | 'lan' | 'vpn' | 'internet' | 'unknown';
export type ComputeNetworkConfidence = 'measured' | 'historical' | 'estimated' | 'unknown';

export interface ComputePeerNetworkMetricsView {
  peerId: string;
  peerInstallationId: string;
  displayName: string;
  connectionClass: ComputePeerConnectionClass;
  rttMs: number | null;
  jitterMs: number | null;
  packetLossPct: number | null;
  throughputBytesPerSec: number | null;
  measurementSource: 'measured' | 'probe' | 'unavailable';
  networkConfidence: ComputeNetworkConfidence;
  sampleAgeMs: number | null;
  measuredAt: string | null;
}

export interface ComputeSchedulerConfigView {
  id: string;
  installationId: string;
  resourceSharingEnabled: boolean;
  mode: ComputeSchedulingMode;
  consumptionEnabled: boolean;
  assistanceEnabled: boolean;
  workStealingEnabled: boolean;
  partitioningEnabled: boolean;
  serviceReplicationEnabled: boolean;
  serviceLoadBalancingEnabled: boolean;
  migrationEnabled?: boolean;
  automaticSchedulingEnabled?: boolean;
  routingBackend?: 'servix_l7_builtin' | 'haproxy';
  speculativeExecutionEnabled: boolean;
  maxPartitionsPerWorkload: number;
  minPartitionDurationMs: number;
  maxTransferOverheadPct: number;
  stragglerSlowdownRatio: number;
  activeDrainingWorkloads?: number;
  activeDrainingReplicas?: number;
  allowedProviders: string[];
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
  cooldownSec: number;
  recoveryHysteresisSec: number;
  maxInboundPerPeer: number;
  minEstimatedBenefitMs: number;
  minEstimatedImprovementPct?: number;
  currentOverloadState: ComputeOverloadState;
  overloadSince: string | null;
  lastAssistanceAt: string | null;
  lastEvaluatedAt: string | null;
  configRevision: number;
  appliedSharingRevision?: number | null;
  sharingCleanupPending?: boolean;
  updatedAt: string;
}

export interface ComputeOverloadStatusView {
  installationId: string;
  resourceSharingEnabled?: boolean;
  state: ComputeOverloadState;
  mode: ComputeSchedulingMode;
  consumptionEnabled: boolean;
  assistanceEnabled: boolean;
  workStealingEnabled: boolean;
  cpuUtilizationPct: number | null;
  cpuPressureAvg10: number | null;
  availableMemoryBytes: number | null;
  memoryPressureAvg10: number | null;
  ioPressureAvg10: number | null;
  diskAwaitMs?: number | null;
  swapUsedPct?: number | null;
  storageLowestFreePct?: number | null;
  networkUtilizationPct?: number | null;
  unhealthyServices?: string[];
  overloadDimensions?: ComputeOverloadDimension[];
  queuedCount: number;
  runningCount: number;
  oldestQueueWaitSec: number;
  eligibleForOffloadCount: number;
  overloadReasons: string[];
  sustainedHits: number;
  requiredSamples: number;
  evaluatedAt: string;
}

export interface ComputeSchedulingCandidateView {
  installationId: string;
  serverName: string;
  isLocal: boolean;
  eligible: boolean;
  score: number;
  estimatedQueueWaitMs: number;
  estimatedTransferMs: number;
  estimatedLocalCompletionMs?: number;
  estimatedRemoteCompletionMs?: number;
  estimatedBenefitMs: number;
  estimatedImprovementPct?: number;
  envPrepMs?: number;
  cachedDependenciesUsed?: boolean;
  networkClass?: ComputePeerConnectionClass;
  networkConfidence?: ComputeNetworkConfidence;
  networkSampleAgeMs?: number | null;
  measuredRttMs?: number | null;
  measuredThroughputBps?: number | null;
  telemetryMeasured?: boolean;
  rejectionReason: string | null;
}

export interface ComputeSchedulingDryRunView {
  evaluatedAt: string;
  resourceSharingEnabled: boolean;
  wouldDistribute: boolean;
  decision: 'scheduled_remote' | 'scheduled_local' | 'deferred' | 'rejected';
  recommendedDestinationInstallationId: string | null;
  recommendedServerName: string | null;
  estimatedLocalCompletionMs: number | null;
  estimatedRemoteCompletionMs: number | null;
  estimatedImprovementMs: number | null;
  estimatedImprovementPct: number | null;
  reason: string;
  candidates: ComputeSchedulingCandidateView[];
}

export interface ComputeSchedulingDecisionView {
  id: string;
  workloadId: string | null;
  workloadName: string | null;
  trigger: 'submission' | 'overload' | 'work_steal' | 'retry' | 'manual';
  mode: ComputeSchedulingMode;
  selectedInstallationId: string | null;
  selectedServerName: string | null;
  decision: 'scheduled_remote' | 'scheduled_local' | 'deferred' | 'rejected' | 'stolen';
  score: number | null;
  reason: string;
  candidates: ComputeSchedulingCandidateView[];
  createdAt: string;
}

export interface ComputeAssistanceSessionView {
  id: string;
  role: 'requester' | 'provider';
  localInstallationId: string;
  remoteInstallationId: string;
  remoteServerName: string | null;
  peerId: string | null;
  state: 'active' | 'cooldown' | 'ended';
  tasksTransferred: number;
  tasksCompleted: number;
  cpuMillicoresContributed: number;
  memoryBytesContributed: number;
  transferOverheadMs: number;
  reclamationEvents: number;
  startedAt: string;
  endedAt: string | null;
  updatedAt: string;
}

export interface ComputeCooperationSummaryView {
  installationId: string;
  resourceSharingEnabled: boolean;
  contributingResourcesEnabled: boolean;
  receivingAssistanceEnabled: boolean;
  autoDistributionEnabled: boolean;
  workStealingEnabled: boolean;
  overload: ComputeOverloadStatusView;
  scheduler: ComputeSchedulerConfigView;
  activeRequestingPeers: number;
  activeProvidingPeers: number;
  localWorkloadsCount?: number;
  remoteWorkloadsCount?: number;
  incomingWorkloadsCount?: number;
  outgoingWorkloadsCount?: number;
  distributedEligiblePct?: number | null;
  totalDataTransferredBytes?: number;
  totalTasksOffloaded: number;
  totalTasksExecutedForPeers: number;
  totalCpuContributedMillicores: number;
  totalMemoryContributedBytes: number;
  totalCpuConsumedMillicores: number;
  totalMemoryConsumedBytes: number;
  peerNetworkMetrics?: ComputePeerNetworkMetricsView[];
  sessions: ComputeAssistanceSessionView[];
  recentDecisions: ComputeSchedulingDecisionView[];
}

// ---------------------------------------------------------------------------
// Servix Compute Phase 5: Intelligent Splitting, Adapters, Profiling & Services
// ---------------------------------------------------------------------------

export const COMPUTE_EXECUTION_PLANS = [
  'local_only',
  'complete_remote_offload',
  'local_plus_one_remote',
  'local_plus_multi_remote',
  'remote_only',
] as const;
export type ComputeExecutionPlanKind = (typeof COMPUTE_EXECUTION_PLANS)[number];

export const COMPUTE_PARTITION_STRATEGIES = [
  'item',
  'range',
  'file',
  'byte_range',
  'application_defined',
  'dependency_aware',
] as const;
export type ComputePartitionStrategyKind = (typeof COMPUTE_PARTITION_STRATEGIES)[number];

export const COMPUTE_AGGREGATION_STRATEGIES = [
  'ordered_concat',
  'file_collection',
  'associative_numeric',
  'record_merge',
  'media_assembly',
  'custom',
] as const;
export type ComputeAggregationStrategyKind = (typeof COMPUTE_AGGREGATION_STRATEGIES)[number];

export interface ComputeAdapterCatalogItemView {
  adapterId: string;
  version: string;
  supportedCategories: string[];
  supportedOperations: string[];
  capabilityDefaults: string[];
}

export interface ComputeWholeWorkloadPlanCandidateView {
  plan: ComputeExecutionPlanKind;
  feasible: boolean;
  estimatedMs: number | null;
  reasons: string[];
  allocations: Record<string, number>;
  inputTransferMs: number;
  outputTransferMs: number;
  criticalExecutionMs: number;
}

export interface ComputeTaskGraphStageView {
  id: string;
  stageId: string;
  stageType: 'prepare' | 'partition' | 'aggregate' | 'validate';
  dependsOn: string[];
  estimatedDurationMs: number;
  state: 'pending' | 'ready' | 'running' | 'completed' | 'failed' | 'blocked';
}

export interface ComputeWorkloadPartitionView {
  id: string;
  partitionId: string;
  partitionIndex: number;
  strategy: ComputePartitionStrategyKind;
  assignedInstallationId: string;
  plannedInstallationId?: string;
  actualInstallationId?: string | null;
  assignedServerName: string | null;
  rangeStart: number;
  rangeEnd: number;
  dependsOn: string[];
  childWorkloadId: string | null;
  state: string;
  claimVersion: number;
  estimatedDurationMs: number;
  actualDurationMs: number | null;
  inputBytes: number;
  estimatedTransferBytes?: number;
  actualTransferredBytes?: number;
  executionOrigin?: 'actual_isolated' | 'local_reference' | null;
  outputBytes: number | null;
  partialChecksumSha256: string | null;
  failureReason: string | null;
}

export interface ComputeAggregationAttemptView {
  id: string;
  strategy: ComputeAggregationStrategyKind;
  status: 'pending' | 'completed' | 'failed';
  verified: boolean;
  outputChecksumSha256: string | null;
  aggregationMs: number | null;
  error: string | null;
  resultSummary: Record<string, unknown> | null;
  createdAt: string;
}

export interface ComputeWorkloadPlanView {
  id: string;
  name: string;
  adapterId: string | null;
  adapterVersion: string | null;
  operation: string;
  chosenPlan: ComputeExecutionPlanKind;
  partitionStrategy: ComputePartitionStrategyKind;
  aggregationStrategy: ComputeAggregationStrategyKind;
  compatible: boolean;
  capabilities: string[];
  totalItems: number;
  partitionCount: number;
  estimatedLocalMs: number | null;
  estimatedDistributedMs: number | null;
  estimatedTransferMs: number;
  estimatedTransferBytes?: number;
  estimatedImprovementPct: number | null;
  predictionConfidence: ComputeNetworkConfidence;
  executionMode?: 'distributed_isolated' | 'local_reference_verification' | 'local_isolated';
  measuredLocalBaselineMs?: number | null;
  measuredDistributedMs?: number | null;
  actualDurationMs: number | null;
  totalTransferredBytes: number;
  partitioningOverheadMs: number;
  aggregationOverheadMs: number;
  schedulingOverheadMs: number;
  state: 'planned' | 'running' | 'aggregating' | 'completed' | 'failed' | 'cancelled' | 'local_fallback';
  selectedDestinations: string[];
  reason: string;
  outputChecksumSha256: string | null;
  outputSummary: Record<string, unknown> | null;
  planCandidates: ComputeWholeWorkloadPlanCandidateView[];
  confidenceBreakdown: Record<string, ComputeNetworkConfidence>;
  partitions?: ComputeWorkloadPartitionView[];
  stages?: ComputeTaskGraphStageView[];
  aggregations?: ComputeAggregationAttemptView[];
  createdAt: string;
  completedAt: string | null;
}

export interface ComputeWorkloadProfileView {
  id: string;
  adapterId: string;
  operation: string;
  imageDigest: string;
  arch: string;
  sampleCount: number;
  avgExecutionMs: number;
  p95ExecutionMs: number | null;
  avgTransferMs: number;
  avgPrepMs: number;
  avgAggregationMs: number;
  avgThroughputItemsPerSec: number | null;
  failureCount: number;
  preemptionCount: number;
  predictionConfidence: ComputeNetworkConfidence;
  updatedAt: string;
}

export interface ComputeStragglerAlertView {
  planId: string;
  partitionId: string;
  workloadId: string;
  installationId: string;
  serverName: string | null;
  elapsedMs: number;
  expectedMs: number;
  slowdownRatio: number;
  actionTaken: 'reduced_weight' | 'reassigned_pending' | 'speculative_duplicate' | 'monitored';
  detectedAt: string;
}

export interface ComputeRegisteredServiceView {
  id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  image: string;
  imageDigest: string;
  servicePort: number;
  healthCheckPath: string;
  command: string[];
  arguments: string[];
  cpuMillicores: number;
  memoryBytes: number;
  minReplicas: number;
  maxReplicas: number;
  targetLatencyMs: number;
  scaleOutCpuPct: number;
  scaleInCooldownSec: number;
  scaleOutCooldownSec: number;
  routingStrategy: 'local_preferred' | 'weighted_health' | 'lowest_latency';
  allowedDestinations: string[];
  secretNames: string[];
  activeReplicaCount: number;
  healthyReplicaCount: number;
  drainingReplicaCount: number;
  totalRoutedRequests: number;
  totalRoutedErrors: number;
  avgResponseLatencyMs: number | null;
  lastScaledAt: string | null;
  replicas?: ComputeServiceReplicaView[];
  routingState?: ComputeRoutingStateView | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComputeServiceReplicaView {
  id: string;
  serviceId: string;
  installationId: string;
  serverName: string | null;
  isLocal: boolean;
  reservationId: string | null;
  allocationId: string | null;
  endpointHost: string;
  endpointPort: number | null;
  state: 'starting' | 'healthy' | 'degraded' | 'draining' | 'stopped' | 'reclaimed';
  healthStatus: 'unknown' | 'healthy' | 'unhealthy';
  weight: number;
  activeConnections: number;
  requestsServed: number;
  errorCount: number;
  avgLatencyMs: number | null;
  lastHealthCheckAt: string | null;
  createdAt: string;
}

export interface ComputeRoutingStateView {
  serviceId: string;
  revision: number;
  backendKind: 'servix_l7_builtin' | 'haproxy_exported';
  localPreferred: boolean;
  healthyEndpoints: Array<{ replicaId: string; installationId: string; weight: number; avgLatencyMs: number | null; isLocal: boolean }>;
  drainingEndpoints: string[];
  haproxyConfigPreview: string;
  updatedAt: string;
}

export interface ComputeBenchmarkRunView {
  id: string;
  suiteName: string;
  adapterId: string;
  operation: string;
  itemCount: number;
  workloadInputBytes: number;
  resourceSharingEnabled: boolean;
  networkProfile: string;
  localDurationMs: number;
  distributedDurationMs: number | null;
  estimatedLocalBaselineMs: number | null;
  speedupRatio: number | null;
  totalTransferredBytes: number;
  partitioningOverheadMs: number;
  schedulingOverheadMs: number;
  prepOverheadMs: number;
  aggregationOverheadMs: number;
  reclamationEvents: number;
  retainedLocalReason: string | null;
  outputVerified: boolean;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ComputePerformanceComparisonView {
  generatedAt: string;
  resourceSharingEnabled: boolean;
  measuredLocalPlansCount: number;
  measuredDistributedPlansCount: number;
  retainedLocalInefficientCount: number;
  totalTransferredBytes: number;
  avgMeasuredLocalMs: number | null;
  avgEstimatedLocalBaselineMs: number | null;
  avgMeasuredDistributedMs: number | null;
  avgTransferMs: number | null;
  avgPrepMs: number | null;
  avgSchedulingMs: number | null;
  avgPartitioningMs: number | null;
  avgAggregationMs: number | null;
  reclamationEventsCount: number;
  recentPlans: ComputeWorkloadPlanView[];
  profiles: ComputeWorkloadProfileView[];
  stragglers: ComputeStragglerAlertView[];
  benchmarks: ComputeBenchmarkRunView[];
}

// ---------------------------------------------------------------------------
// Servix Compute Final Phase: Supported Workload Relocation & Migration
// ---------------------------------------------------------------------------

export const COMPUTE_MIGRATION_STRATEGIES = [
  'restart_relocation',
  'checkpoint_relocation',
  'stopped_container_relocation',
  'kvm_vm_migration',
] as const;
export type ComputeMigrationStrategy = (typeof COMPUTE_MIGRATION_STRATEGIES)[number];

/** Only migration strategies whose end-to-end execution + cleanup path is implemented and verified. */
export const SUPPORTED_COMPUTE_MIGRATION_STRATEGIES = ['restart_relocation'] as const;
export type SupportedComputeMigrationStrategy = (typeof SUPPORTED_COMPUTE_MIGRATION_STRATEGIES)[number];

export const COMPUTE_MIGRATION_TARGET_KINDS = [
  'workload',
  'service',
  'container',
  'kvm_vm',
] as const;
export type ComputeMigrationTargetKind = (typeof COMPUTE_MIGRATION_TARGET_KINDS)[number];

export const SUPPORTED_COMPUTE_MIGRATION_TARGET_KINDS = ['workload', 'service', 'container'] as const;


export const COMPUTE_MIGRATION_STATES = [
  'planned',
  'preflight_passed',
  'preflight_failed',
  'reserving',
  'transferring',
  'verifying_destination',
  'switching',
  'cleanup_source',
  'rollback_pending',
  'cancel_pending',
  'completed',
  'rolled_back',
  'failed',
  'cancelled',
] as const;
export type ComputeMigrationState = (typeof COMPUTE_MIGRATION_STATES)[number];

export interface ComputeMigrationCompatibilityReport {
  compatible: boolean;
  strategy: ComputeMigrationStrategy;
  liveSupported: boolean;
  reasons: string[];
  prerequisites: Record<string, boolean>;
  estimatedTransferBytes: number;
  estimatedDowntimeMs: number | null;
  requiresSourceStopBeforeStart: boolean;
}

export interface ComputeMigrationView {
  id: string;
  sourceInstallationId: string;
  sourceServerName: string | null;
  destinationInstallationId: string;
  destinationServerName: string | null;
  targetKind: ComputeMigrationTargetKind;
  targetId: string;
  strategy: ComputeMigrationStrategy;
  live: boolean;
  state: ComputeMigrationState;
  reservationId: string | null;
  newWorkloadId: string | null;
  checkpointDigest: string | null;
  stateBytesTransferred: number;
  compatibilityReport: ComputeMigrationCompatibilityReport;
  reason: string;
  error: string | null;
  initiatedByUserId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComputeMigrationDryRunView {
  evaluatedAt: string;
  resourceSharingEnabled: boolean;
  migrationEnabled: boolean;
  compatible: boolean;
  strategy: ComputeMigrationStrategy;
  live: boolean;
  sourceInstallationId: string;
  destinationInstallationId: string;
  compatibilityReport: ComputeMigrationCompatibilityReport;
  reason: string;
}
