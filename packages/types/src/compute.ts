import type { ConnectRoleLabel } from './connect.js';

export const COMPUTE_PROTOCOL_VERSION = '1.0' as const;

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
  psiSomeAvg10: number | null;
  psiFullAvg10: number | null;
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
  scheduleTimezone: string;
  scheduleWindows: ComputeScheduleWindow[];
  windowClosePolicy: ComputeWindowClosePolicy;
  protectionMode: ComputeProtectionMode;
  cpuPressureThresholdPct: number;
  memoryPressureThresholdPct: number;
  ioPressureThresholdPct: number;
  recoveryStabilizationSec: number;
  criticalServices: string[];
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
