import type {
  ComputeAggregatePoolView,
  ComputeCapacityBreakdown,
  ComputeContributionMode,
  ComputeEligibilityReasonCode,
  ComputeNodeHardwareInventory,
  ComputeNodeSummary,
  ComputeProtectionState,
  ComputeScheduleWindow,
} from '@servix/types';

export interface PolicyCalcInput {
  enabled: boolean;
  mode: ComputeContributionMode;
  maxCpuMillicores: number;
  maxMemoryBytes: number;
  maxStorageBytes: number;
  minCpuHeadroomPct: number;
  minAvailableMemoryBytes: number;
  minFreeStorageBytes: number;
  maxConcurrentWorkloads: number;
  approvedGpuIds?: string[];
  gpuEnabled?: boolean;
  maxGpuMemoryBytes?: number;
  scheduleTimezone: string;
  scheduleWindows: ComputeScheduleWindow[];
  emergencyStopActive: boolean;
  policyRevision: number;
  lastAppliedRevision: number;
  enforcementVerified: boolean;
}

export interface CommittedResources {
  committedCpuMillicores: number;
  pendingCpuMillicores: number;
  committedMemoryBytes: number;
  pendingMemoryBytes: number;
  committedStorageBytes: number;
  pendingStorageBytes: number;
  activeWorkloadsCount: number;
  allocatedGpuIndices?: number[];
  committedGpuMemoryBytes?: number;
}

/**
 * Evaluate whether `now` falls inside at least one configured schedule window
 * in the destination server's IANA timezone (handles midnight-crossing windows).
 */
export function isScheduleWindowActive(
  windows: readonly ComputeScheduleWindow[],
  timezone: string,
  now = new Date(),
): boolean {
  if (!windows.length) return false;

  let weekday = now.getUTCDay();
  let minutesNow = now.getUTCHours() * 60 + now.getUTCMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const map = new Map(parts.map((p) => [p.type, p.value]));
    const dayStr = map.get('weekday') ?? 'Sun';
    const dayLookup: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    weekday = dayLookup[dayStr] ?? weekday;
    const h = Number(map.get('hour') ?? '0') % 24;
    const m = Number(map.get('minute') ?? '0');
    minutesNow = h * 60 + m;
  } catch {
    // Fallback to UTC if an invalid timezone string was stored
  }

  const prevWeekday = (weekday + 6) % 7;

  const parseMin = (hhmm: string): number => {
    const [hh, mm] = hhmm.split(':').map(Number);
    return (hh ?? 0) * 60 + (mm ?? 0);
  };

  for (const w of windows) {
    const start = parseMin(w.startTime);
    const end = parseMin(w.endTime);
    if (start === end) {
      if (w.daysOfWeek.includes(weekday)) return true;
      continue;
    }
    if (start < end) {
      if (w.daysOfWeek.includes(weekday) && minutesNow >= start && minutesNow < end) return true;
    } else {
      // Crosses midnight (e.g. 22:00 -> 06:00)
      if (w.daysOfWeek.includes(weekday) && minutesNow >= start) return true;
      if (w.daysOfWeek.includes(prevWeekday) && minutesNow < end) return true;
    }
  }
  return false;
}

/**
 * Deterministic destination capacity calculation.
 * Never double-subtracts shared CPU usage (uses `nonSharedDemandMillicores`),
 * never counts swap as ordinary available RAM, and fails closed with structured reason codes.
 */
export function calculateCapacityBreakdown(opts: {
  policy: PolicyCalcInput;
  inventory: ComputeNodeHardwareInventory | null;
  committed: CommittedResources;
  protectionState: ComputeProtectionState;
  criticalServicesHealthy?: boolean;
  peerAuthorized?: boolean;
  now?: Date;
}): ComputeCapacityBreakdown {
  const { policy, inventory, committed, protectionState } = opts;
  const now = opts.now ?? new Date();
  const reasonCodes: ComputeEligibilityReasonCode[] = [];

  if (!policy.enabled || policy.mode === 'disabled') {
    reasonCodes.push('CONTRIBUTION_DISABLED');
  }
  if (policy.emergencyStopActive || protectionState === 'emergency_stop') {
    reasonCodes.push('EMERGENCY_STOP_ACTIVE');
  }
  if (opts.peerAuthorized === false) {
    reasonCodes.push('PEER_NOT_AUTHORIZED');
  }
  if (policy.mode === 'scheduled' && !isScheduleWindowActive(policy.scheduleWindows, policy.scheduleTimezone, now)) {
    reasonCodes.push('SCHEDULE_INACTIVE');
  }
  if (opts.criticalServicesHealthy === false) {
    reasonCodes.push('CRITICAL_SERVICE_UNHEALTHY');
  }
  if (protectionState === 'critical') {
    reasonCodes.push('PROTECTION_CRITICAL');
  } else if (protectionState === 'restricted') {
    reasonCodes.push('PROTECTION_RESTRICTED');
  }

  if (!inventory) {
    reasonCodes.push('TELEMETRY_UNAVAILABLE');
    return emptyCapacityBreakdown(policy, committed, reasonCodes);
  }

  const ageMs = now.getTime() - Date.parse(inventory.collectedAt);
  if (!Number.isFinite(ageMs) || ageMs > inventory.staleAfterSec * 1000 * 2) {
    reasonCodes.push('TELEMETRY_STALE');
  }
  if (!inventory.telemetryComplete || inventory.cpu.nonSharedDemandMillicores == null) {
    reasonCodes.push('TELEMETRY_UNAVAILABLE');
  }

  const caps = inventory.capabilities;
  if (caps.cgroupsVersion !== 'v2' || (!caps.cpuQuotaSupported && !caps.memoryMaxSupported)) {
    reasonCodes.push('UNSUPPORTED_ENFORCEMENT');
  }
  if (policy.enabled && (!policy.enforcementVerified || policy.lastAppliedRevision < policy.policyRevision)) {
    reasonCodes.push('ENFORCEMENT_NOT_VERIFIED');
  }

  const physicalCpuMillicores = inventory.cpu.logicalProcessors * 1000;
  const effectiveCpuMillicores = inventory.cpu.effectiveMillicores;
  const nonSharedDemand = inventory.cpu.nonSharedDemandMillicores ?? effectiveCpuMillicores;
  const reservedCpuHeadroomMillicores = Math.round((effectiveCpuMillicores * policy.minCpuHeadroomPct) / 100);

  // CPU: eligible = min(maxContribution, effective - nonSharedDemand - headroom) - committedAndPending
  const cpuCeilingAfterHeadroom = Math.max(0, effectiveCpuMillicores - nonSharedDemand - reservedCpuHeadroomMillicores);
  const maxCpuBudget = policy.mode === 'fixed'
    ? Math.min(policy.maxCpuMillicores, Math.max(0, effectiveCpuMillicores - reservedCpuHeadroomMillicores))
    : Math.min(policy.maxCpuMillicores, cpuCeilingAfterHeadroom);

  const totalCommittedCpu = committed.committedCpuMillicores + committed.pendingCpuMillicores;
  const rawEligibleCpu = Math.max(0, maxCpuBudget - totalCommittedCpu);

  // Memory: prevent overcommitment; never treat swap as available RAM
  const availMem = inventory.memory.availableBytes;
  const totalMem = inventory.memory.totalBytes;
  const sharedMem = inventory.memory.sharedUsageBytes;
  const memAfterHeadroom = Math.max(0, availMem - policy.minAvailableMemoryBytes + sharedMem);
  const maxMemBudget = Math.min(policy.maxMemoryBytes, memAfterHeadroom);
  const totalCommittedMem = committed.committedMemoryBytes + committed.pendingMemoryBytes;
  const rawEligibleMem = Math.max(0, maxMemBudget - totalCommittedMem);

  // Storage: sum approved storage pools only
  const approvedPools = inventory.storagePools.filter((p) => p.approved);
  const approvedTotal = approvedPools.reduce((s, p) => s + p.totalBytes, 0);
  const approvedAvailable = approvedPools.reduce((s, p) => s + p.availableBytes, 0);
  const sharedStorage = approvedPools.reduce((s, p) => s + p.sharedUsageBytes, 0);
  const storageAfterReserve = Math.max(0, approvedAvailable - policy.minFreeStorageBytes + sharedStorage);
  const maxStorageBudget = Math.min(policy.maxStorageBytes, storageAfterReserve);
  const totalCommittedStorage = committed.committedStorageBytes + committed.pendingStorageBytes;
  const rawEligibleStorage = Math.max(0, maxStorageBudget - totalCommittedStorage);

  if (committed.activeWorkloadsCount >= policy.maxConcurrentWorkloads) {
    reasonCodes.push('MAX_WORKLOADS_REACHED');
  }

  const hardBlocked = reasonCodes.length > 0;
  const eligibleCpu = hardBlocked ? 0 : rawEligibleCpu;
  const eligibleMem = hardBlocked ? 0 : rawEligibleMem;
  const eligibleStorage = hardBlocked ? 0 : rawEligibleStorage;

  const enforceableCpu = caps.cpuQuotaSupported ? eligibleCpu : 0;
  const enforceableMem = caps.memoryMaxSupported ? eligibleMem : 0;

  const busyGpuSet = new Set(committed.allocatedGpuIndices ?? []);
  const eligibleGpus =
    policy.enabled && policy.gpuEnabled && !hardBlocked
      ? inventory.gpus.filter(
          (g) =>
            g.driverAvailable &&
            g.runtimeSupported &&
            !busyGpuSet.has(g.index) &&
            (policy.approvedGpuIds?.length ? policy.approvedGpuIds.includes(g.deviceId) || policy.approvedGpuIds.includes(String(g.index)) : true),
        )
      : [];
  const rawGpuMem = eligibleGpus.reduce((s, g) => s + (g.memoryTotalBytes ?? 0), 0);
  const remainingGpuCap =
    policy.maxGpuMemoryBytes && policy.maxGpuMemoryBytes > 0
      ? Math.max(0, policy.maxGpuMemoryBytes - (committed.committedGpuMemoryBytes ?? 0))
      : rawGpuMem;
  const eligibleGpuMemoryBytes = Math.min(remainingGpuCap, rawGpuMem);

  return {
    physicalCpuMillicores,
    effectiveCpuMillicores,
    nonSharedCpuDemandMillicores: inventory.cpu.nonSharedDemandMillicores,
    sharedCpuUsageMillicores: inventory.cpu.sharedUsageMillicores,
    reservedCpuHeadroomMillicores,
    maxContributedCpuMillicores: policy.enabled ? policy.maxCpuMillicores : 0,
    committedCpuMillicores: committed.committedCpuMillicores,
    pendingReservedCpuMillicores: committed.pendingCpuMillicores,
    eligibleCpuMillicores: eligibleCpu,
    enforceableCpuMillicores: enforceableCpu,

    totalMemoryBytes: totalMem,
    availableMemoryBytes: availMem,
    sharedMemoryUsageBytes: sharedMem,
    minAvailableMemoryReserveBytes: policy.minAvailableMemoryBytes,
    maxContributedMemoryBytes: policy.enabled ? policy.maxMemoryBytes : 0,
    committedMemoryBytes: committed.committedMemoryBytes,
    pendingReservedMemoryBytes: committed.pendingMemoryBytes,
    eligibleMemoryBytes: eligibleMem,
    enforceableMemoryBytes: enforceableMem,

    approvedStorageTotalBytes: approvedTotal,
    approvedStorageAvailableBytes: approvedAvailable,
    sharedStorageUsageBytes: sharedStorage,
    minFreeStorageReserveBytes: policy.minFreeStorageBytes,
    maxContributedStorageBytes: policy.enabled ? policy.maxStorageBytes : 0,
    committedStorageBytes: committed.committedStorageBytes,
    pendingReservedStorageBytes: committed.pendingStorageBytes,
    eligibleStorageBytes: eligibleStorage,

    activeWorkloadsCount: committed.activeWorkloadsCount,
    maxConcurrentWorkloads: policy.maxConcurrentWorkloads,
    eligibleGpuCount: eligibleGpus.length,
    eligibleGpuMemoryBytes,
    eligible: !hardBlocked && eligibleCpu > 0 && eligibleMem > 0,
    reasonCodes: [...new Set(reasonCodes)],
  };
}

function emptyCapacityBreakdown(
  policy: PolicyCalcInput,
  committed: CommittedResources,
  reasonCodes: ComputeEligibilityReasonCode[],
): ComputeCapacityBreakdown {
  return {
    physicalCpuMillicores: 0,
    effectiveCpuMillicores: 0,
    nonSharedCpuDemandMillicores: null,
    sharedCpuUsageMillicores: 0,
    reservedCpuHeadroomMillicores: 0,
    maxContributedCpuMillicores: policy.enabled ? policy.maxCpuMillicores : 0,
    committedCpuMillicores: committed.committedCpuMillicores,
    pendingReservedCpuMillicores: committed.pendingCpuMillicores,
    eligibleCpuMillicores: 0,
    enforceableCpuMillicores: 0,

    totalMemoryBytes: 0,
    availableMemoryBytes: 0,
    sharedMemoryUsageBytes: 0,
    minAvailableMemoryReserveBytes: policy.minAvailableMemoryBytes,
    maxContributedMemoryBytes: policy.enabled ? policy.maxMemoryBytes : 0,
    committedMemoryBytes: committed.committedMemoryBytes,
    pendingReservedMemoryBytes: committed.pendingMemoryBytes,
    eligibleMemoryBytes: 0,
    enforceableMemoryBytes: 0,

    approvedStorageTotalBytes: 0,
    approvedStorageAvailableBytes: 0,
    sharedStorageUsageBytes: 0,
    minFreeStorageReserveBytes: policy.minFreeStorageBytes,
    maxContributedStorageBytes: policy.enabled ? policy.maxStorageBytes : 0,
    committedStorageBytes: committed.committedStorageBytes,
    pendingReservedStorageBytes: committed.pendingStorageBytes,
    eligibleStorageBytes: 0,

    activeWorkloadsCount: committed.activeWorkloadsCount,
    maxConcurrentWorkloads: policy.maxConcurrentWorkloads,
    eligible: false,
    reasonCodes: [...new Set(reasonCodes)],
  };
}

/**
 * Aggregate node inventories and capacities across the local installation and directly connected peers.
 * Deduplicates by installationId, excludes offline/stale nodes from eligible totals,
 * and computes capacity-weighted CPU and memory utilization.
 */
export function buildAggregatePool(localInstallationId: string, rawNodes: ComputeNodeSummary[]): ComputeAggregatePoolView {
  const deduped = new Map<string, ComputeNodeSummary>();
  for (const n of rawNodes) {
    const existing = deduped.get(n.installationId);
    if (!existing || n.isLocal || (!existing.isLocal && (n.lastUpdatedAt ?? '') > (existing.lastUpdatedAt ?? ''))) {
      deduped.set(n.installationId, n);
    }
  }
  const nodes = [...deduped.values()].sort((a, b) => Number(b.isLocal) - Number(a.isLocal) || a.serverName.localeCompare(b.serverName));

  let totalPhysicalCpuMillicores = 0;
  let totalEffectiveCpuMillicores = 0;
  let totalInstalledMemoryBytes = 0;
  let totalApprovedStorageBytes = 0;
  let totalGpus = 0;

  let cpuWeightedUsed = 0;
  let cpuWeightedTotal = 0;
  let memWeightedUsed = 0;
  let memWeightedTotal = 0;

  let totalContributedCpuMillicores = 0;
  let totalContributedMemoryBytes = 0;
  let totalContributedStorageBytes = 0;
  let totalEligibleCpuMillicores = 0;
  let totalEligibleMemoryBytes = 0;
  let totalEligibleStorageBytes = 0;
  let totalReservedCpuMillicores = 0;
  let totalReservedMemoryBytes = 0;
  let totalReservedStorageBytes = 0;
  let totalActiveSharedCpuMillicores = 0;
  let totalActiveSharedMemoryBytes = 0;

  let onlineNodeCount = 0;
  let contributingNodeCount = 0;
  let restrictedNodeCount = 0;
  let protectedNodeCount = 0;
  let unavailableNodeCount = 0;

  for (const node of nodes) {
    const isReachable = node.connectionState === 'local' || node.connectionState === 'online';
    if (isReachable && !node.stale) onlineNodeCount++;
    else unavailableNodeCount++;

    if (node.protectionState === 'restricted' || node.protectionState === 'throttling') restrictedNodeCount++;
    if (node.protectionState === 'critical' || node.protectionState === 'emergency_stop' || node.protectionState === 'recovering') {
      protectedNodeCount++;
    }

    const inv = node.inventory;
    if (inv) {
      totalPhysicalCpuMillicores += inv.cpu.logicalProcessors * 1000;
      totalEffectiveCpuMillicores += inv.cpu.effectiveMillicores;
      totalInstalledMemoryBytes += inv.memory.totalBytes;
      totalApprovedStorageBytes += inv.storagePools.filter((p) => p.approved).reduce((s, p) => s + p.totalBytes, 0);
      totalGpus += inv.gpus.length;

      if (isReachable && !node.stale && inv.cpu.utilizationPct != null) {
        cpuWeightedUsed += (inv.cpu.effectiveMillicores * inv.cpu.utilizationPct) / 100;
        cpuWeightedTotal += inv.cpu.effectiveMillicores;
      }
      if (isReachable && !node.stale && inv.memory.totalBytes > 0) {
        memWeightedUsed += inv.memory.usedBytes;
        memWeightedTotal += inv.memory.totalBytes;
      }
    }

    const cap = node.capacity;
    if (cap && isReachable && !node.stale) {
      if (node.contributionEnabled && cap.eligibleCpuMillicores > 0) contributingNodeCount++;
      totalContributedCpuMillicores += cap.maxContributedCpuMillicores;
      totalContributedMemoryBytes += cap.maxContributedMemoryBytes;
      totalContributedStorageBytes += cap.maxContributedStorageBytes;
      totalEligibleCpuMillicores += cap.eligibleCpuMillicores;
      totalEligibleMemoryBytes += cap.eligibleMemoryBytes;
      totalEligibleStorageBytes += cap.eligibleStorageBytes;
      totalReservedCpuMillicores += cap.committedCpuMillicores + cap.pendingReservedCpuMillicores;
      totalReservedMemoryBytes += cap.committedMemoryBytes + cap.pendingReservedMemoryBytes;
      totalReservedStorageBytes += cap.committedStorageBytes + cap.pendingReservedStorageBytes;
      totalActiveSharedCpuMillicores += cap.sharedCpuUsageMillicores;
      totalActiveSharedMemoryBytes += cap.sharedMemoryUsageBytes;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    localInstallationId,
    totalPhysicalCpuMillicores,
    totalEffectiveCpuMillicores,
    totalInstalledMemoryBytes,
    totalApprovedStorageBytes,
    totalGpus,
    weightedCpuUtilizationPct: cpuWeightedTotal > 0 ? Math.round((cpuWeightedUsed / cpuWeightedTotal) * 1000) / 10 : null,
    weightedMemoryUtilizationPct: memWeightedTotal > 0 ? Math.round((memWeightedUsed / memWeightedTotal) * 1000) / 10 : null,
    totalContributedCpuMillicores,
    totalContributedMemoryBytes,
    totalContributedStorageBytes,
    totalEligibleCpuMillicores,
    totalEligibleMemoryBytes,
    totalEligibleStorageBytes,
    totalReservedCpuMillicores,
    totalReservedMemoryBytes,
    totalReservedStorageBytes,
    totalActiveSharedCpuMillicores,
    totalActiveSharedMemoryBytes,
    onlineNodeCount,
    contributingNodeCount,
    restrictedNodeCount,
    protectedNodeCount,
    unavailableNodeCount,
    nodes,
  };
}
