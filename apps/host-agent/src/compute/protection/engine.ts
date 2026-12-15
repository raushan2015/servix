// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type {
  ComputeAppliedEnforcementStatus,
  ComputeProtectionMode,
  ComputeProtectionState,
} from '@servix/types';
import { readMeminfo } from '../../collectors/memory.js';
import { env } from '../../env.js';
import { hostCmd } from '../../host-cmd.js';
import type { Sampler } from '../../sampler.js';
import { ComputeCgroupManager } from '../cgroups/cgroup-manager.js';
import { ComputeWorkloadRegistry, type ManagedWorkloadExecutor } from '../runtime/registry.js';
import type { WorkloadSpec } from '../runtime/driver.js';
import { allocationKey, assertManagedDirectory, isSafeStorageRoot, pathAbsent, removeIsolatedWorkspace } from '../isolation/workspace.js';
import { ComputeInventoryCollector, readPsi } from '../inventory/collect.js';

export interface LocalProtectionPolicyConfig {
  installationId: string;
  enabled: boolean;
  emergencyStopActive: boolean;
  emergencyStopReason: string | null;
  protectionMode: ComputeProtectionMode;
  maxCpuMillicores: number;
  maxMemoryBytes: number;
  maxDiskReadBps: number | null;
  maxDiskWriteBps: number | null;
  maxPids: number;
  maxStorageBytes?: number;
  minCpuHeadroomPct: number;
  minAvailableMemoryBytes: number;
  cpuPressureThresholdPct: number;
  memoryPressureThresholdPct: number;
  ioPressureThresholdPct: number;
  recoveryStabilizationSec: number;
  criticalServices: string[];
  approvedStoragePaths: string[];
  allowImagePull?: boolean;
  approvedRegistries?: string[];
  approvedImagePatterns?: string[];
  maxImageCacheBytes?: number;
  maxConcurrentImagePulls?: number;
  maxArtifactCacheBytes?: number;
  maxPeerTransferBps?: number | null;
  policyRevision: number;
}

export interface LocalProtectionEventRecord {
  id: string;
  kind: string;
  previousState: ComputeProtectionState | null;
  nextState: ComputeProtectionState | null;
  detail: string;
  metrics: Record<string, unknown> | null;
  createdAt: string;
}

export interface LocalProtectionSnapshot {
  installationId: string;
  state: ComputeProtectionState;
  evaluatedAt: string;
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
  activeWorkloadCount: number;
  throttleActive: boolean;
  emergencyStopActive: boolean;
  recoveringUntil: string | null;
  oomEventsObserved: number;
  lastAppliedEnforcement: ComputeAppliedEnforcementStatus | null;
  recentEvents: LocalProtectionEventRecord[];
}

const DEFAULT_POLICY: LocalProtectionPolicyConfig = {
  installationId: 'local',
  enabled: false,
  emergencyStopActive: false,
  emergencyStopReason: null,
  protectionMode: 'balanced',
  maxCpuMillicores: 0,
  maxMemoryBytes: 0,
  maxDiskReadBps: null,
  maxDiskWriteBps: null,
  maxPids: 64,
  maxStorageBytes: 0,
  minCpuHeadroomPct: 25,
  minAvailableMemoryBytes: 1024 * 1024 * 1024,
  cpuPressureThresholdPct: 20,
  memoryPressureThresholdPct: 15,
  ioPressureThresholdPct: 30,
  recoveryStabilizationSec: 30,
  criticalServices: [],
  approvedStoragePaths: ['/var/lib/servix/compute'],
  allowImagePull: false,
  approvedRegistries: [],
  approvedImagePatterns: [],
  maxImageCacheBytes: 4 * 1024 ** 3,
  maxConcurrentImagePulls: 1,
  maxArtifactCacheBytes: 2 * 1024 ** 3,
  maxPeerTransferBps: null,
  policyRevision: 1,
};

/**
 * Autonomous local production protection engine.
 * Persists policy state locally on disk so protection, dynamic throttling,
 * emergency stop, and cleanup continue working even if the API, DB, or network is down.
 */
export class ComputeProtectionEngine {
  private policy: LocalProtectionPolicyConfig = { ...DEFAULT_POLICY };
  private state: ComputeProtectionState = 'disabled';
  private evaluatedAt = new Date().toISOString();
  private currentSharedCpuBudgetMillicores = 0;
  private currentSharedCpuMillicores = 0;
  private currentSharedMemoryBytes = 0;
  private productionCpuPct: number | null = null;
  private productionMemoryAvailableBytes: number | null = null;
  private cpuPressureAvg10: number | null = null;
  private memoryPressureAvg10: number | null = null;
  private ioPressureAvg10: number | null = null;
  private unhealthyServices: string[] = [];
  private recoveringUntilMs: number | null = null;
  private oomEventsObserved = 0;
  private throttleActive = false;
  private lastAppliedEnforcement: ComputeAppliedEnforcementStatus | null = null;
  private readonly events: LocalProtectionEventRecord[] = [];
  private timer?: NodeJS.Timeout;
  private ticking = false;
  private readonly statePath: string;
  private stateWrite = Promise.resolve();
  private sharingPending = false;
  private latencyHoldUntil = 0;
  private reclaiming?: Promise<number>;

  private reclaimContributions() {
    if (!this.reclaiming) {
      this.reclaiming = this.registry.terminateShared('protection').finally(() => { this.reclaiming = undefined; });
    }
    return this.reclaiming;
  }

  async reportLocalLatency() {
    if (!this.policy.enabled || this.policy.emergencyStopActive) return { terminatedCount: 0 };
    const now = Date.now();
    const first = now >= this.latencyHoldUntil;
    this.latencyHoldUntil = now + Math.max(5, this.policy.recoveryStabilizationSec) * 1000;
    if (first) this.recordEvent('protection_restricted', this.state, this.getSnapshot().state,
      'Repeated local response latency or errors suspended contribution', { until: this.latencyHoldUntil });
    const terminatedCount = await this.reclaimContributions();
    return { terminatedCount };
  }
  private effectiveHostCpuMillicores = 1000;
  private sharingState: { resourceSharingEnabled: boolean; configRevision: number; synced: boolean } = {
    resourceSharingEnabled: false,
    configRevision: 1,
    synced: false,
  };

  readonly registry: ComputeWorkloadRegistry;
  private recoveryRoots = new Set<string>();
  private reconciliation?: ReturnType<ComputeProtectionEngine['inspectOrphans']>;

  constructor(
    private readonly sampler: Sampler,
    private readonly inventory: ComputeInventoryCollector,
    private readonly cgroups: ComputeCgroupManager,
    executor: ComputeWorkloadRegistry | ManagedWorkloadExecutor,
    stateDir = env.stateDir,
  ) {
    this.registry = executor instanceof ComputeWorkloadRegistry ? executor : new ComputeWorkloadRegistry([executor]);
    this.statePath = join(stateDir, 'compute-protection-state.json');
  }

  async init(): Promise<void> {
    await this.loadPersistedState();
    this.propagateImagePolicy();
    await this.reconcileOnStartup();
    if (this.policy.enabled && !this.policy.emergencyStopActive) {
      this.state = 'normal';
      this.currentSharedCpuBudgetMillicores = this.policy.maxCpuMillicores;
      this.lastAppliedEnforcement = await this.cgroups.applyPolicyLimits({
        enabled: true,
        policyRevision: this.policy.policyRevision,
        maxCpuMillicores: this.policy.maxCpuMillicores,
        maxMemoryBytes: this.policy.maxMemoryBytes,
        maxDiskReadBps: this.policy.maxDiskReadBps,
        maxDiskWriteBps: this.policy.maxDiskWriteBps,
        maxPids: this.policy.maxPids,
        approvedStoragePaths: this.policy.approvedStoragePaths,
      });
    } else if (this.policy.emergencyStopActive) {
      this.state = 'emergency_stop';
      this.currentSharedCpuBudgetMillicores = 0;
    } else {
      this.state = 'disabled';
      this.currentSharedCpuBudgetMillicores = 0;
    }
    await this.evaluateOnce();
  }

  startLoop(intervalMs = 5_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.evaluateOnce().catch(() => undefined);
    }, intervalMs);
    this.timer.unref();
  }

  stopLoop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async loadPersistedState(): Promise<void> {
    try {
      const raw = await readFile(this.statePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<{
        policy: LocalProtectionPolicyConfig;
        recoveryRoots: string[];
        sharingState: { resourceSharingEnabled: boolean; configRevision: number; synced?: boolean };
      }>;
      this.recoveryRoots = new Set(parsed.recoveryRoots ?? []);
      if (parsed.policy) {
        this.policy = { ...DEFAULT_POLICY, ...parsed.policy };
      }
      if (parsed.sharingState) {
        this.sharingState = {
          resourceSharingEnabled: Boolean(parsed.sharingState.resourceSharingEnabled),
          configRevision: Number(parsed.sharingState.configRevision ?? 1),
          synced: Boolean(parsed.sharingState.synced),
        };
      }
    } catch {
      // Fresh host without persisted compute policy yet; remains disabled by default.
    }
  }

  private persistState(requireConfirmation = false): Promise<void> {
    // Serialize policy and sharing updates so an older write cannot replace a newer revision.
    const snapshot = JSON.stringify({
      policy: this.policy,
      sharingState: this.sharingState,
      recoveryRoots: [...this.recoveryRoots],
      updatedAt: new Date().toISOString(),
    });
    const write = this.stateWrite.then(async () => {
      await mkdir(dirname(this.statePath), { recursive: true });
      const pending = `${this.statePath}.${randomUUID()}.tmp`;
      try {
        await writeFile(pending, snapshot, { flag: 'wx', mode: 0o600, flush: true });
        await rename(pending, this.statePath);
      } finally {
        await rm(pending, { force: true });
      }
    });
    // Emergency termination must still run on a read-only filesystem.
    this.stateWrite = write.catch(() => undefined);
    return requireConfirmation ? write : this.stateWrite;
  }

  async syncSharingState(next: {
    resourceSharingEnabled: boolean;
    configRevision: number;
    reclaimActive?: boolean;
  }): Promise<{ resourceSharingEnabled: boolean; configRevision: number; terminatedCount: number }> {
    const { configRevision, resourceSharingEnabled } = next;
    if (!Number.isSafeInteger(configRevision) || configRevision < 1 ||
        (this.sharingState.synced && (configRevision < this.sharingState.configRevision ||
          (configRevision === this.sharingState.configRevision && resourceSharingEnabled !== this.sharingState.resourceSharingEnabled)))) {
      throw new Error('Invalid or stale sharing revision');
    }
    if (!next.reclaimActive && !this.sharingPending && this.sharingState.synced &&
        this.sharingState.configRevision === configRevision) {
      return { resourceSharingEnabled, configRevision, terminatedCount: 0 };
    }
    const requested = { resourceSharingEnabled, configRevision, synced: true };
    this.sharingPending = true;
    this.sharingState = requested;
    await this.persistState(true);
    if (this.sharingState !== requested) throw new Error('Sharing revision was superseded');
    this.sharingPending = false;
    let terminatedCount = 0;
    if (!resourceSharingEnabled && next.reclaimActive) {
      terminatedCount = await this.registry.terminateShared('protection');
      if (this.sharingState !== requested) throw new Error('Sharing revision was superseded');
    }
    this.recordEvent(
      this.sharingState.resourceSharingEnabled ? 'sharing_enabled' : 'sharing_disabled',
      this.state,
      this.state,
      `Resource sharing synced: enabled=${this.sharingState.resourceSharingEnabled}, rev=${this.sharingState.configRevision}`,
      { resourceSharingEnabled: this.sharingState.resourceSharingEnabled, configRevision: this.sharingState.configRevision, terminatedCount },
    );
    return {
      resourceSharingEnabled: this.sharingState.resourceSharingEnabled,
      configRevision: this.sharingState.configRevision,
      terminatedCount,
    };
  }

  approvedStorageRoots() { return [...this.policy.approvedStoragePaths]; }
  maxArtifactCacheBytes() { return this.policy.maxArtifactCacheBytes ?? 2 * 1024 ** 3; }

  private propagateImagePolicy() {
    this.registry.get('docker')?.updateImagePolicy?.({
      allowImagePull: Boolean(this.policy.allowImagePull),
      approvedRegistries: this.policy.approvedRegistries ?? [],
      approvedImagePatterns: this.policy.approvedImagePatterns ?? [],
      maxImageCacheBytes: this.policy.maxImageCacheBytes ?? 4 * 1024 ** 3,
      maxConcurrentImagePulls: this.policy.maxConcurrentImagePulls ?? 1,
    });
  }

  allowsWorkload(spec: WorkloadSpec) {
    if (this.policy.emergencyStopActive || this.state === 'emergency_stop' || this.state === 'critical') {
      return false;
    }
    if (spec.selfOrigin !== true) {
      if (this.sharingPending || this.latencyHoldUntil > Date.now()) return false;
      if (
        spec.expectedConfigRevision != null &&
        (!this.sharingState.resourceSharingEnabled || spec.expectedConfigRevision !== this.sharingState.configRevision)
      ) {
        return false;
      }
      if (this.sharingState.synced && !this.sharingState.resourceSharingEnabled) {
        return false;
      }
    }
    if (spec.selfOrigin === true) {
      if (this.state === 'restricted') return false;
      if (!this.policy.enabled) return true;
      return (
        this.lastAppliedEnforcement?.verified === true &&
        spec.cpuMillicores <= this.policy.maxCpuMillicores &&
        spec.memoryBytes <= this.policy.maxMemoryBytes &&
        spec.maxStorageBytes <= (this.policy.maxStorageBytes ?? 0) &&
        spec.pidsLimit <= this.policy.maxPids
      );
    }
    return (
      this.policy.enabled &&
      (this.state === 'normal' || this.state === 'throttling' || this.state === 'recovering') &&
      this.lastAppliedEnforcement?.verified === true &&
      spec.cpuMillicores <= this.policy.maxCpuMillicores &&
      spec.memoryBytes <= this.policy.maxMemoryBytes &&
      spec.maxStorageBytes <= (this.policy.maxStorageBytes ?? 0) &&
      spec.pidsLimit <= this.policy.maxPids
    );
  }

  reconcileOnStartup() {
    const previous = this.reconciliation ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(() => this.inspectOrphans());
    this.reconciliation = next;
    return next.finally(() => { if (this.reconciliation === next) this.reconciliation = undefined; });
  }

  private async inspectOrphans() {
    const roots = [...new Set([...this.recoveryRoots, ...this.policy.approvedStoragePaths])];
    const driverResults = await this.registry.reconcile(roots);
    const found = new Set(driverResults.map(r => r.allocationId));
    const failures = new Map<string, { allocationId: string; remainingPids: number; error?: string }>();
    for (const r of driverResults) if (!r.ok) failures.set(r.allocationId, {
      allocationId: r.allocationId, remainingPids: r.remainingPids, error: r.error ?? 'Runtime cleanup incomplete',
    });

    const dirs = new Map<string, string[]>();
    for (const root of roots) {
      if (!isSafeStorageRoot(root)) throw new Error('Invalid reconciliation root');
      const base = join(root, 'workspaces');
      if (await pathAbsent(base)) continue;
      await assertManagedDirectory(root);
      await assertManagedDirectory(base);
      for (const entry of await readdir(base, { withFileTypes: true })) {
        if (!entry.name.startsWith('alloc-')) continue;
        const id = allocationKey(entry.name.slice(6));
        dirs.set(id, [...dirs.get(id) ?? [], join(base, entry.name)]);
      }
    }
    const active = () => this.registry.listActive().map(h => h.allocationId);
    // Phase 3 systemd scopes used the first 16 characters of the allocation ID.
    const identify = (id: string) => [...dirs.keys(), ...active()].find(full => full === id ||
      (id.length === 16 && full.startsWith(id))) ?? id;
    const groups = await this.cgroups.listManagedAllocations();
    for (const group of groups) {
      const id = identify(group.allocationId);
      if (active().includes(id)) continue;
      found.add(id);
      try {
        const result = await this.cgroups.killAndRemoveAllocation({ cgroupPath: group.cgroupPath });
        if (!result.killed || result.remainingPids !== 0 || !await pathAbsent(group.cgroupPath)) {
          failures.set(id, { allocationId: id, remainingPids: result.remainingPids, error: 'Managed cgroup cleanup incomplete' });
        }
      } catch (e) { failures.set(id, { allocationId: id, remainingPids: -1, error: String(e) }); }
    }
    for (const [id, paths] of dirs) {
      if (active().includes(id) || failures.has(id)) continue;
      found.add(id);
      for (const path of paths) {
        if (!await removeIsolatedWorkspace(path)) failures.set(id, { allocationId: id, remainingPids: 0, error: 'Workspace remains' });
      }
    }
    const remaining = await this.cgroups.listManagedAllocations();
    const managedCgroupAllocationIds = remaining.map(group => identify(group.allocationId));
    for (const [index, group] of remaining.entries()) {
      const id = managedCgroupAllocationIds[index]!;
      if (found.has(id) && !failures.has(id)) failures.set(id, { allocationId: id, remainingPids: group.pids.length, error: 'Managed cgroup remains' });
    }
    return { reachable: true as const, orphansFound: found.size, orphansCleaned: found.size - failures.size,
      activeAllocationIds: active(), managedCgroupAllocationIds, failedCleanups: [...failures.values()] };
  }

  async syncPolicy(next: LocalProtectionPolicyConfig): Promise<ComputeAppliedEnforcementStatus> {
    for (const root of this.policy.approvedStoragePaths) this.recoveryRoots.add(root);
    this.policy = { ...DEFAULT_POLICY, ...next };
    await this.persistState();
    this.propagateImagePolicy();

    if (this.policy.emergencyStopActive) {
      await this.activateEmergencyStop(this.policy.emergencyStopReason ?? 'Emergency stop active in policy');
    } else if (!this.policy.enabled) {
      const prev = this.state;
      this.state = 'disabled';
      this.throttleActive = false;
      this.recoveringUntilMs = null;
      this.currentSharedCpuBudgetMillicores = 0;
      await this.registry.terminateShared('protection');
      if (prev !== 'disabled') {
        this.recordEvent('policy_disabled', prev, 'disabled', 'Resource contribution disabled', null);
      }
    } else {
      if (this.state === 'disabled') {
        this.state = 'normal';
        this.currentSharedCpuBudgetMillicores = this.policy.maxCpuMillicores;
        this.recordEvent('policy_enabled', 'disabled', 'normal', `Resource contribution enabled (rev ${this.policy.policyRevision})`, null);
      }
    }

    this.lastAppliedEnforcement = await this.cgroups.applyPolicyLimits({
      enabled: this.policy.enabled && !this.policy.emergencyStopActive,
      policyRevision: this.policy.policyRevision,
      maxCpuMillicores: this.policy.maxCpuMillicores,
      maxMemoryBytes: this.policy.maxMemoryBytes,
      maxDiskReadBps: this.policy.maxDiskReadBps,
      maxDiskWriteBps: this.policy.maxDiskWriteBps,
      maxPids: this.policy.maxPids,
      approvedStoragePaths: this.policy.approvedStoragePaths,
    });

    await this.evaluateOnce();
    return this.lastAppliedEnforcement;
  }

  async activateEmergencyStop(reason: string): Promise<{ terminatedCount: number; snapshot: LocalProtectionSnapshot }> {
    const prev = this.state;
    this.policy.emergencyStopActive = true;
    this.policy.emergencyStopReason = reason;
    this.policy.enabled = false;
    this.state = 'emergency_stop';
    this.throttleActive = false;
    this.recoveringUntilMs = null;
    this.currentSharedCpuBudgetMillicores = 0;
    await this.persistState();

    const terminatedCount = await this.registry.terminateAll('emergency_stop');
    this.lastAppliedEnforcement = await this.cgroups.applyPolicyLimits({
      enabled: false,
      policyRevision: this.policy.policyRevision,
      maxCpuMillicores: 0,
      maxMemoryBytes: 0,
      maxDiskReadBps: null,
      maxDiskWriteBps: null,
      maxPids: 0,
      approvedStoragePaths: this.policy.approvedStoragePaths,
    });
    this.recordEvent('emergency_stop_activated', prev, 'emergency_stop', `${reason} (terminated ${terminatedCount} workload(s))`, { terminatedCount });
    return { terminatedCount, snapshot: this.getSnapshot() };
  }

  async clearEmergencyStop(): Promise<LocalProtectionSnapshot> {
    const prev = this.state;
    this.policy.emergencyStopActive = false;
    this.policy.emergencyStopReason = null;
    this.state = this.policy.enabled ? 'recovering' : 'disabled';
    this.recoveringUntilMs = this.policy.enabled ? Date.now() + this.policy.recoveryStabilizationSec * 1000 : null;
    await this.persistState();
    this.recordEvent('emergency_stop_cleared', prev, this.state, 'Emergency stop cleared by authorized administrator', null);
    return this.getSnapshot();
  }

  /** Evaluate local CPU, memory, PSI pressure, and critical services — independent of network/API. */
  async evaluateOnce(simulatedOverride?: {
    productionCpuPct?: number;
    availableMemoryBytes?: number;
    cpuPressureAvg10?: number;
    memoryPressureAvg10?: number;
    ioPressureAvg10?: number;
    unhealthyServices?: string[];
  }): Promise<LocalProtectionSnapshot> {
    if (this.ticking) return this.getSnapshot();
    this.ticking = true;
    try {
      const now = Date.now();
      this.evaluatedAt = new Date(now).toISOString();

      // Autonomous destination lease enforcement even when API / Postgres / Redis are down
      const expiredReaped = await this.registry.enforceExpiredLeases().catch(() => 0);
      if (expiredReaped > 0) {
        this.recordEvent('lease_expired_reaped', this.state, this.state, `Autonomously terminated ${expiredReaped} lease-expired workload(s)`, { expiredReaped });
      }

      const cgroupDir = await this.cgroups.resolveParentCgroupDir();
      const shared = await this.inventory.sampleSharedUsage(cgroupDir);
      this.currentSharedCpuMillicores = shared.cpuMillicores;
      this.currentSharedMemoryBytes = shared.memoryBytes;

      if (cgroupDir) {
        const stats = await this.cgroups.readStats(cgroupDir).catch(() => null);
        if (stats) this.oomEventsObserved = stats.memoryOomKillEvents;
      }

      // Refresh host effective CPU capacity lazily
      const inv = await this.inventory.collect({ approvedStoragePaths: this.policy.approvedStoragePaths }).catch(() => null);
      if (inv) {
        this.effectiveHostCpuMillicores = Math.max(1000, inv.cpu.effectiveMillicores);
      }

      const mem = await readMeminfo();
      const [psiCpu, psiMem, psiIo] = await Promise.all([
        readPsi('/proc/pressure/cpu'),
        readPsi('/proc/pressure/memory'),
        readPsi('/proc/pressure/io'),
      ]);

      const totalCpuPct = this.sampler.cpu.pct;
      const sharedPct = (shared.cpuMillicores / this.effectiveHostCpuMillicores) * 100;
      const prodCpuPct = simulatedOverride?.productionCpuPct ?? Math.max(0, Math.round((totalCpuPct - sharedPct) * 10) / 10);
      const availMem = simulatedOverride?.availableMemoryBytes ?? mem.available;

      this.productionCpuPct = prodCpuPct;
      this.productionMemoryAvailableBytes = availMem;
      this.cpuPressureAvg10 = simulatedOverride?.cpuPressureAvg10 ?? psiCpu.someAvg10;
      this.memoryPressureAvg10 = simulatedOverride?.memoryPressureAvg10 ?? psiMem.someAvg10;
      this.ioPressureAvg10 = simulatedOverride?.ioPressureAvg10 ?? psiIo.someAvg10;
      this.unhealthyServices = simulatedOverride?.unhealthyServices ?? (await this.checkCriticalServices(this.policy.criticalServices));

      if (this.policy.emergencyStopActive) {
        this.state = 'emergency_stop';
        this.currentSharedCpuBudgetMillicores = 0;
        this.throttleActive = false;
        return this.getSnapshot();
      }

      if (!this.policy.enabled) {
        this.state = 'disabled';
        this.currentSharedCpuBudgetMillicores = 0;
        this.throttleActive = false;
        return this.getSnapshot();
      }

      // Retry late starts and incomplete stops without touching locally owned services.
      if (this.latencyHoldUntil > Date.now()) {
        await this.reclaimContributions().catch(() => undefined);
      }

      const modeMult =
        this.policy.protectionMode === 'aggressive'
          ? 0.75
          : this.policy.protectionMode === 'conservative'
            ? 1.25
            : 1.0;

      const cpuCritThreshold = Math.min(95, 100 - this.policy.minCpuHeadroomPct * 0.5);
      const cpuWarnThreshold = Math.max(20, 100 - this.policy.minCpuHeadroomPct - Math.round(15 / modeMult));
      const memCritBytes = this.policy.minAvailableMemoryBytes;
      const memWarnBytes = Math.round(memCritBytes * 1.25);

      const cpuPsiCrit = this.policy.cpuPressureThresholdPct * modeMult;
      const memPsiCrit = this.policy.memoryPressureThresholdPct * modeMult;
      const ioPsiCrit = this.policy.ioPressureThresholdPct * modeMult;

      const criticalPressure =
        availMem < memCritBytes ||
        prodCpuPct >= cpuCritThreshold ||
        (this.memoryPressureAvg10 ?? 0) >= memPsiCrit ||
        (this.cpuPressureAvg10 ?? 0) >= cpuPsiCrit * 1.5;

      const isCritical = criticalPressure || this.unhealthyServices.length > 0;
      const isThrottling =
        !isCritical &&
        (prodCpuPct >= cpuWarnThreshold ||
          (this.cpuPressureAvg10 ?? 0) >= cpuPsiCrit ||
          (this.ioPressureAvg10 ?? 0) >= ioPsiCrit);

      const isRestricted =
        !isCritical &&
        !isThrottling &&
        (availMem < memWarnBytes || (this.memoryPressureAvg10 ?? 0) >= memPsiCrit * 0.6);

      const prevState = this.state;

      if (isCritical) {
        this.state = 'critical';
        this.recoveringUntilMs = null;
        this.throttleActive = false;
        this.currentSharedCpuBudgetMillicores = 0;
        // An unavailable service probe alone must not stop the owner's own tasks.
        const killed = criticalPressure
          ? await this.registry.terminateAll('protection')
          : await this.reclaimContributions();
        if (prevState !== 'critical') {
          this.recordEvent(
            'protection_critical',
            prevState,
            'critical',
            `Critical threshold breached (prodCpu=${prodCpuPct}%, availMem=${Math.round(availMem / 1048576)}MiB, unhealthy=${this.unhealthyServices.join(',') || 'none'}); terminated ${killed} workload(s)`,
            { prodCpuPct, availMem, killed },
          );
        }
      } else if (isThrottling) {
        this.state = 'throttling';
        this.recoveringUntilMs = null;
        this.throttleActive = true;
        // Dynamically compute remaining CPU budget after production demand + reserved headroom
        const headroomM = Math.round((this.effectiveHostCpuMillicores * this.policy.minCpuHeadroomPct) / 100);
        const prodM = Math.round((this.effectiveHostCpuMillicores * prodCpuPct) / 100);
        const dynamicBudget = Math.min(
          this.policy.maxCpuMillicores,
          Math.max(50, this.effectiveHostCpuMillicores - prodM - headroomM),
        );
        if (dynamicBudget !== this.currentSharedCpuBudgetMillicores) {
          if (!await this.cgroups.adjustParentCpuQuota(dynamicBudget).catch(() => false)) {
            this.state = 'restricted';
            this.throttleActive = false;
            this.recordEvent('protection_restricted', prevState, 'restricted', 'CPU quota adjustment failed', { dynamicBudget });
            return this.getSnapshot();
          }
          this.currentSharedCpuBudgetMillicores = dynamicBudget;
          this.recordEvent(
            'cpu_throttling_adjusted',
            prevState,
            'throttling',
            `Adjusted shared CPU budget to ${dynamicBudget} millicores (prodCpu=${prodCpuPct}%)`,
            { dynamicBudget, prodCpuPct },
          );
        }
      } else if (isRestricted) {
        this.state = 'restricted';
        this.recoveringUntilMs = null;
        this.throttleActive = false;
        if (prevState !== 'restricted') {
          this.recordEvent('protection_restricted', prevState, 'restricted', 'Memory/pressure approaching reserve threshold; restricting new admissions', { availMem });
        }
      } else {
        // Healthy readings: apply recovery hysteresis before returning to 'normal'
        if (prevState === 'critical' || prevState === 'throttling' || prevState === 'restricted' || prevState === 'recovering') {
          if (this.recoveringUntilMs == null) {
            this.state = 'recovering';
            this.recoveringUntilMs = now + this.policy.recoveryStabilizationSec * 1000;
            this.recordEvent('protection_recovering', prevState, 'recovering', `Pressure cleared; stabilizing for ${this.policy.recoveryStabilizationSec}s`, null);
          } else if (now >= this.recoveringUntilMs) {
            if (!await this.cgroups.adjustParentCpuQuota(this.policy.maxCpuMillicores).catch(() => false)) {
              this.state = 'restricted';
              this.recordEvent('protection_restricted', prevState, 'restricted', 'CPU quota restoration failed', null);
              return this.getSnapshot();
            }
            this.state = 'normal';
            this.recoveringUntilMs = null;
            this.throttleActive = false;
            this.currentSharedCpuBudgetMillicores = this.policy.maxCpuMillicores;
            this.recordEvent('protection_restored', 'recovering', 'normal', 'Stabilization window complete; restored full contribution budget', null);
          } else {
            this.state = 'recovering';
          }
        } else {
          this.state = 'normal';
          this.throttleActive = false;
          this.currentSharedCpuBudgetMillicores = this.policy.maxCpuMillicores;
        }
      }

      return this.getSnapshot();
    } finally {
      this.ticking = false;
    }
  }

  private async checkCriticalServices(services: string[]): Promise<string[]> {
    if (!services.length) return [];
    if (services.length > 32 || services.some(svc => !/^[A-Za-z0-9_.@-]{1,128}$/.test(svc))) return services;
    // systemctl returns success when ANY unit is active. Check each output line.
    const result = await hostCmd(['systemctl', 'is-active', '--', ...services], 2_000).catch(() => null);
    const states = result?.out.trim().split(/\r?\n/);
    if (!states || states.length !== services.length) return services;
    return services.filter((_, i) => !['active', 'reloading', 'refreshing'].includes(states[i]!));
  }

  private recordEvent(
    kind: string,
    previousState: ComputeProtectionState | null,
    nextState: ComputeProtectionState | null,
    detail: string,
    metrics: Record<string, unknown> | null,
  ): void {
    this.events.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      previousState,
      nextState,
      detail,
      metrics,
      createdAt: new Date().toISOString(),
    });
    if (this.events.length > 100) this.events.length = 100;
  }

  getSnapshot(): LocalProtectionSnapshot {
    const suspended = this.latencyHoldUntil > Date.now() && this.policy.enabled &&
      !this.policy.emergencyStopActive && this.state !== 'critical';
    return {
      installationId: this.policy.installationId,
      state: suspended ? 'restricted' : this.state,
      evaluatedAt: this.evaluatedAt,
      autonomousMode: true,
      productionCpuPct: this.productionCpuPct,
      sharedCpuMillicores: this.currentSharedCpuMillicores,
      currentSharedCpuBudgetMillicores: suspended ? 0 : this.currentSharedCpuBudgetMillicores,
      productionMemoryAvailableBytes: this.productionMemoryAvailableBytes,
      sharedMemoryCurrentBytes: this.currentSharedMemoryBytes,
      currentSharedMemoryBudgetBytes: !suspended && this.policy.enabled && !this.policy.emergencyStopActive ? this.policy.maxMemoryBytes : 0,
      cpuPressureAvg10: this.cpuPressureAvg10,
      memoryPressureAvg10: this.memoryPressureAvg10,
      ioPressureAvg10: this.ioPressureAvg10,
      criticalServicesHealthy: this.unhealthyServices.length === 0,
      unhealthyServices: [...this.unhealthyServices],
      activeDiagnosticCount: this.registry.activeCount('diagnostic'),
      activeWorkloadCount: this.registry.activeCount(),
      throttleActive: this.throttleActive,
      emergencyStopActive: this.policy.emergencyStopActive,
      recoveringUntil: this.recoveringUntilMs ? new Date(this.recoveringUntilMs).toISOString() : null,
      oomEventsObserved: this.oomEventsObserved,
      lastAppliedEnforcement: this.lastAppliedEnforcement,
      recentEvents: this.events.slice(0, 20),
    };
  }
}
