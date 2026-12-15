// Author: RAUSHAN KUMAR CHAUDHARY
export type WorkloadStopReason = 'user' | 'protection' | 'emergency_stop' | 'timeout';
export interface ManagedWorkloadHandle { allocationId: string; selfOrigin?: boolean }
export interface CleanupVerificationResult {
  ok: boolean;
  allocationId: string;
  terminated: boolean;
  remainingPids: number;
  cgroupRemoved: boolean;
  workspaceRemoved: boolean;
  containerRemoved: boolean;
  error?: string | null;
}
export const unverified = (allocationId: string, error: string): CleanupVerificationResult => ({
  ok: false, allocationId, error, terminated: false, remainingPids: -1,
  cgroupRemoved: false, workspaceRemoved: false, containerRemoved: false,
});

export interface ManagedWorkloadExecutor {
  readonly runtimeKind: string;
  activeCount(): number;
  listActive(): ManagedWorkloadHandle[];
  terminateExecution(id: string, reason: WorkloadStopReason): Promise<CleanupVerificationResult>;
  terminateAll(reason: WorkloadStopReason): Promise<number>;
  fence?(allocationIds: string[]): void;
  reconcile?(approvedRoots: string[]): Promise<CleanupVerificationResult[]>;
  enforceExpiredLeases?(): Promise<number>;
  updateImagePolicy?(policy: {
    allowImagePull?: boolean;
    approvedRegistries?: string[];
    approvedImagePatterns?: string[];
    maxImageCacheBytes?: number;
    maxConcurrentImagePulls?: number;
  }): void;
}

/** Retain cancellation decisions beyond the maximum lifetime of an in-flight launch request. */
export class WorkloadLaunchFence {
  private readonly expires = new Map<string, number>();
  add(ids: string[]) {
    const now = Date.now();
    for (const [id, until] of this.expires) if (until <= now) this.expires.delete(id);
    for (const id of ids) this.expires.set(id, now + 10 * 60_000);
  }
  has(id: string) { return (this.expires.get(id) ?? 0) > Date.now(); }
}

export class ComputeWorkloadRegistry {
  private readonly drivers = new Map<string, ManagedWorkloadExecutor>();

  constructor(executors: ManagedWorkloadExecutor[] = []) {
    for (const executor of executors) this.register(executor);
  }

  register(executor: ManagedWorkloadExecutor) {
    if (this.drivers.has(executor.runtimeKind)) throw new Error('Duplicate compute runtime');
    this.drivers.set(executor.runtimeKind, executor);
  }

  get(kind: string) { return this.drivers.get(kind); }

  activeCount(kind?: string) {
    if (kind) return this.get(kind)?.activeCount() ?? 0;
    return [...this.drivers.values()].reduce((sum, driver) => sum + driver.activeCount(), 0);
  }

  listActive() { return [...this.drivers.values()].flatMap(driver => driver.listActive()); }

  async terminateShared(reason: WorkloadStopReason) {
    const releases = [...this.drivers.values()].flatMap((driver) =>
      driver.listActive()
        .filter((handle) => handle.selfOrigin === false)
        .map(({ allocationId }) => driver.terminateExecution(allocationId, reason)),
    );
    const results = await Promise.all(releases);
    if (results.some((result) => !result.ok)) throw new Error('Shared allocation cleanup is incomplete');
    return results.length;
  }

  async terminateAll(reason: WorkloadStopReason) {
    const counts = await Promise.all([...this.drivers.values()].map(driver => driver.terminateAll(reason)));
    return counts.reduce((sum, count) => sum + count, 0);
  }

  fence(ids: string[]) {
    for (const driver of this.drivers.values()) driver.fence?.(ids);
  }

  async reconcile(roots: string[]) {
    const results = [];
    for (const driver of this.drivers.values()) results.push(...await driver.reconcile?.(roots) ?? []);
    return results;
  }

  async enforceExpiredLeases(): Promise<number> {
    const counts = await Promise.all([...this.drivers.values()].map(d => d.enforceExpiredLeases?.() ?? Promise.resolve(0)));
    return counts.reduce((s, n) => s + n, 0);
  }
}
