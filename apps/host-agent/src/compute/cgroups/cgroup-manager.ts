import { access, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathAbsent } from '../isolation/workspace.js';
import type { ComputeAppliedEnforcementStatus, ComputeEnforcementCapabilities } from '@servix/types';
import { read, readNum } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { detectComputeCapabilities } from '../capabilities/detect.js';

export interface PolicyLimitsInput {
  enabled: boolean;
  policyRevision: number;
  maxCpuMillicores: number;
  maxMemoryBytes: number;
  maxDiskReadBps: number | null;
  maxDiskWriteBps: number | null;
  maxPids: number;
  approvedStoragePaths: string[];
  cpuWeight?: number;
}

export interface AllocationLimitsInput {
  allocationId: string;
  cpuMillicores: number;
  memoryMaxBytes: number;
  memoryHighBytes?: number;
  diskReadBps?: number | null;
  diskWriteBps?: number | null;
  pidsLimit: number;
  storagePath?: string;
}

export interface CgroupStatsSnapshot {
  cpuUsageUsec: number | null;
  cpuNrThrottled: number | null;
  cpuThrottledUsec: number | null;
  memoryCurrentBytes: number | null;
  memoryPeakBytes: number | null;
  memoryHighEvents: number;
  memoryMaxEvents: number;
  memoryOomEvents: number;
  memoryOomKillEvents: number;
  pidsCurrent: number | null;
  ioReadBytes: number | null;
  ioWriteBytes: number | null;
}

const exists = (p: string) => access(p).then(() => true, () => false);

// A cgroup removed before open gives ENOENT. Removal after open can give ENODEV on read.
export function isCgroupTeardownError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException)?.code;
  return code === 'ENOENT' || code === 'ENODEV';
}

async function inspectCgroupEntry<T>(path: string, inspect: () => Promise<T>): Promise<T | null> {
  try {
    return await inspect();
  } catch (error) {
    if (!isCgroupTeardownError(error)) throw error;
    // Never certify an empty inventory on the strength of an unreadable directory.
    if (await pathAbsent(path)) return null;
    throw new Error('Cannot verify managed cgroup inventory', { cause: error });
  }
}

export function formatCpuQuotaPct(millicores: number): string {
  const pct = Math.max(1, Math.round(millicores / 10));
  return `${pct}%`;
}

export function parseCpuMax(raw: string | null): number | null {
  if (!raw) return null;
  const [quotaStr, periodStr] = raw.trim().split(/\s+/);
  if (!quotaStr || quotaStr === 'max') return null;
  const quota = Number(quotaStr);
  const period = Number(periodStr || '100000');
  if (!Number.isFinite(quota) || !Number.isFinite(period) || period <= 0) return null;
  return Math.round((quota / period) * 1000);
}

/** Resolve block device major:minor for a path via /proc/1/mountinfo so io.max targets the real underlying device. */
export async function resolveBlockMajorMinor(targetPath: string): Promise<string | null> {
  const mountinfo = await read('/proc/1/mountinfo');
  if (!mountinfo) return null;

  let bestMount = '';
  let bestDev: string | null = null;
  for (const line of mountinfo.split('\n')) {
    const [pre] = line.split(' - ');
    if (!pre) continue;
    const fields = pre.split(' ');
    const majMin = fields[2];
    const rootSub = fields[3];
    const mountPoint = (fields[4] ?? '').replace(/\\040/g, ' ');
    if (!majMin || !mountPoint || rootSub !== '/') continue;
    if (targetPath === mountPoint || targetPath.startsWith(mountPoint === '/' ? '/' : `${mountPoint}/`)) {
      if (mountPoint.length >= bestMount.length) {
        bestMount = mountPoint;
        bestDev = majMin;
      }
    }
  }
  if (!bestDev) return null;

  // For partitions or stacked dm/md devices, resolve whole-disk major:minor when needed by io.max.
  const [maj, min] = bestDev.split(':');
  if (!maj || !min) return null;
  const devSys = `/sys/dev/block/${maj}:${min}`;
  try {
    const part = await read(`${devSys}/partition`);
    if (part != null) {
      // Parent block device lives one directory up from the symlink target
      const { realpath } = await import('node:fs/promises');
      const resolved = await realpath(devSys);
      const parentDev = await read(`${resolved}/../dev`);
      if (parentDev?.trim()) return parentDev.trim();
    }
  } catch {
    // Fall back to resolved major:minor
  }
  return bestDev;
}

/** Resolve `/dev/<name>` for Docker `--device-read-bps` / `--device-write-bps` from a path. */
export async function resolveBlockDevicePath(targetPath: string): Promise<{ majMin: string; devPath: string } | null> {
  const majMin = await resolveBlockMajorMinor(targetPath);
  if (!majMin) return null;
  const uevent = await read(`/sys/dev/block/${majMin}/uevent`);
  const match = uevent ? /^DEVNAME=(.+)$/m.exec(uevent) : null;
  if (!match?.[1]) return null;
  const devPath = `/dev/${match[1].trim()}`;
  return (await exists(devPath)) ? { majMin, devPath } : null;
}

export class ComputeCgroupManager {
  readonly cgroupfsBaseDir: string;
  readonly systemdSliceName: string;

  constructor(opts?: { cgroupfsBaseDir?: string; systemdSliceName?: string }) {
    this.cgroupfsBaseDir = opts?.cgroupfsBaseDir ?? '/sys/fs/cgroup/servix-compute';
    this.systemdSliceName = opts?.systemdSliceName ?? 'servix-compute.slice';
  }

  /** Actual cgroup directory path on disk for the active hierarchy. */
  async resolveParentCgroupDir(caps?: ComputeEnforcementCapabilities): Promise<string | null> {
    const c = caps ?? (await detectComputeCapabilities());
    if (c.cgroupsVersion !== 'v2') return null;
    if (c.cgroupHierarchy === 'systemd_slice') {
      // systemd maps `servix-compute.slice` under `/sys/fs/cgroup/servix.slice/servix-compute.slice`.
      return `/sys/fs/cgroup/servix.slice/${this.systemdSliceName}`;
    }
    if (c.cgroupHierarchy === 'cgroupfs_v2') {
      return this.cgroupfsBaseDir;
    }
    return null;
  }

  /** Ensure direct cgroupfs v2 hierarchy exists and controllers are delegated into it. */
  async ensureCgroupfsDir(dir: string): Promise<void> {
    const parent = dir.slice(0, dir.lastIndexOf('/')) || '/sys/fs/cgroup';
    await mkdir(dir, { recursive: true });
    const available = ((await read(`${parent}/cgroup.controllers`)) ?? '').trim().split(/\s+/).filter(Boolean);
    const want = ['cpu', 'io', 'memory', 'pids'].filter((k) => available.includes(k));
    if (want.length) {
      const token = want.map((k) => `+${k}`).join(' ');
      await writeFile(`${parent}/cgroup.subtree_control`, `${token}\n`).catch(() => undefined);
    }
    const dirCtrls = ((await read(`${dir}/cgroup.controllers`)) ?? '').trim().split(/\s+/).filter(Boolean);
    const subWant = ['cpu', 'io', 'memory', 'pids'].filter((k) => dirCtrls.includes(k));
    if (subWant.length) {
      await writeFile(`${dir}/cgroup.subtree_control`, `${subWant.map((k) => `+${k}`).join(' ')}\n`).catch(() => undefined);
    }
  }

  /** Apply aggregate resource budget to the managed compute slice/cgroup and read back kernel settings. */
  async applyPolicyLimits(input: PolicyLimitsInput): Promise<ComputeAppliedEnforcementStatus> {
    const caps = await detectComputeCapabilities();
    const unsupportedControls: string[] = [];

    if (caps.cgroupsVersion !== 'v2' || caps.cgroupHierarchy === 'unsupported') {
      return {
        appliedRevision: input.policyRevision,
        verified: false,
        appliedAt: new Date().toISOString(),
        hierarchyPath: null,
        cpuQuotaMillicores: null,
        cpuWeight: null,
        memoryHighBytes: null,
        memoryMaxBytes: null,
        memorySwapMaxBytes: null,
        diskReadBps: null,
        diskWriteBps: null,
        pidsMax: null,
        unsupportedControls: ['cgroups_v2_required'],
        error: 'Linux cgroups v2 unified hierarchy is unavailable on this host',
      };
    }

    if (!input.enabled) {
      return {
        appliedRevision: input.policyRevision,
        verified: true,
        appliedAt: new Date().toISOString(),
        hierarchyPath: caps.cgroupHierarchy === 'systemd_slice' ? this.systemdSliceName : this.cgroupfsBaseDir,
        cpuQuotaMillicores: 0,
        cpuWeight: null,
        memoryHighBytes: 0,
        memoryMaxBytes: 0,
        memorySwapMaxBytes: 0,
        diskReadBps: null,
        diskWriteBps: null,
        pidsMax: 0,
        unsupportedControls: [],
        error: null,
      };
    }

    const cpuWeight = Math.min(10000, Math.max(1, input.cpuWeight ?? 50));
    const memMax = Math.max(16 * 1024 * 1024, input.maxMemoryBytes);
    const memHigh = Math.max(12 * 1024 * 1024, Math.floor(memMax * 0.85));
    const pidsMax = Math.max(4, input.maxPids);

    if (caps.cgroupHierarchy === 'systemd_slice') {
      const props = [
        `CPUQuota=${formatCpuQuotaPct(Math.max(100, input.maxCpuMillicores))}`,
        `CPUWeight=${cpuWeight}`,
        `MemoryHigh=${memHigh}`,
        `MemoryMax=${memMax}`,
        'MemorySwapMax=0',
        `TasksMax=${pidsMax}`,
      ];
      if (input.maxDiskReadBps || input.maxDiskWriteBps) {
        const storagePath = input.approvedStoragePaths[0] ?? '/var/lib/servix/compute';
        const majMin = await resolveBlockMajorMinor(storagePath);
        if (majMin && caps.ioMaxSupported) {
          if (input.maxDiskReadBps) props.push(`IOReadBandwidthMax=/dev/block/${majMin} ${input.maxDiskReadBps}`);
          if (input.maxDiskWriteBps) props.push(`IOWriteBandwidthMax=/dev/block/${majMin} ${input.maxDiskWriteBps}`);
        } else {
          unsupportedControls.push('io_max_device_unresolved');
        }
      }

      const res = await hostCmd(['systemctl', 'set-property', '--runtime', this.systemdSliceName, ...props], 5_000);
      if (res.code !== 0) {
        return {
          appliedRevision: input.policyRevision,
          verified: false,
          appliedAt: new Date().toISOString(),
          hierarchyPath: this.systemdSliceName,
          cpuQuotaMillicores: null,
          cpuWeight: null,
          memoryHighBytes: null,
          memoryMaxBytes: null,
          memorySwapMaxBytes: null,
          diskReadBps: null,
          diskWriteBps: null,
          pidsMax: null,
          unsupportedControls,
          error: res.err || 'systemctl set-property failed',
        };
      }

      // Read back from systemd properties (since empty slice dirs are removed by systemd until a child runs)
      const show = await hostCmd(
        [
          'systemctl',
          'show',
          this.systemdSliceName,
          '-p',
          'CPUQuotaPerSecUSec',
          '-p',
          'CPUWeight',
          '-p',
          'MemoryHigh',
          '-p',
          'MemoryMax',
          '-p',
          'MemorySwapMax',
          '-p',
          'TasksMax',
        ],
        4_000,
      );
      const kv = parseSystemdShow(show.out);
      const readCpu = parseSystemdDurationToMillicores(kv.CPUQuotaPerSecUSec);
      const readMemMax = parseSystemdBytes(kv.MemoryMax);
      const readMemHigh = parseSystemdBytes(kv.MemoryHigh);
      const readSwapMax = parseSystemdBytes(kv.MemorySwapMax);
      const readTasksMax = kv.TasksMax && /^\d+$/.test(kv.TasksMax) ? Number(kv.TasksMax) : null;
      const readWeight = kv.CPUWeight && /^\d+$/.test(kv.CPUWeight) ? Number(kv.CPUWeight) : null;

      return {
        appliedRevision: input.policyRevision,
        verified: readCpu != null && readMemMax != null && readTasksMax != null,
        appliedAt: new Date().toISOString(),
        hierarchyPath: this.systemdSliceName,
        cpuQuotaMillicores: readCpu,
        cpuWeight: readWeight,
        memoryHighBytes: readMemHigh,
        memoryMaxBytes: readMemMax,
        memorySwapMaxBytes: readSwapMax,
        diskReadBps: input.maxDiskReadBps,
        diskWriteBps: input.maxDiskWriteBps,
        pidsMax: readTasksMax,
        unsupportedControls,
        error: null,
      };
    }

    // Direct cgroupfs v2 fallback (OpenRC or cgroupfs test environment)
    try {
      await this.ensureCgroupfsDir(this.cgroupfsBaseDir);
      const periodUs = 100_000;
      const quotaUs = Math.max(10_000, Math.round((input.maxCpuMillicores / 1000) * periodUs));
      if (caps.cpuQuotaSupported) {
        await writeFile(`${this.cgroupfsBaseDir}/cpu.max`, `${quotaUs} ${periodUs}\n`);
        await writeFile(`${this.cgroupfsBaseDir}/cpu.weight`, `${cpuWeight}\n`).catch(() => undefined);
      } else {
        unsupportedControls.push('cpu.max');
      }
      if (caps.memoryMaxSupported) {
        await writeFile(`${this.cgroupfsBaseDir}/memory.high`, `${memHigh}\n`).catch(() => undefined);
        await writeFile(`${this.cgroupfsBaseDir}/memory.max`, `${memMax}\n`);
        await writeFile(`${this.cgroupfsBaseDir}/memory.swap.max`, '0\n').catch(() => undefined);
        await writeFile(`${this.cgroupfsBaseDir}/memory.oom.group`, '1\n').catch(() => undefined);
      } else {
        unsupportedControls.push('memory.max');
      }
      if (caps.pidsMaxSupported) {
        await writeFile(`${this.cgroupfsBaseDir}/pids.max`, `${pidsMax}\n`);
      } else {
        unsupportedControls.push('pids.max');
      }
      if ((input.maxDiskReadBps || input.maxDiskWriteBps) && caps.ioMaxSupported) {
        const majMin = await resolveBlockMajorMinor(input.approvedStoragePaths[0] ?? '/var/lib/servix/compute');
        if (majMin) {
          const parts = [majMin];
          if (input.maxDiskReadBps) parts.push(`rbps=${input.maxDiskReadBps}`);
          if (input.maxDiskWriteBps) parts.push(`wbps=${input.maxDiskWriteBps}`);
          await writeFile(`${this.cgroupfsBaseDir}/io.max`, `${parts.join(' ')}\n`).catch(() => unsupportedControls.push('io.max'));
        } else {
          unsupportedControls.push('io.max');
        }
      }

      // Read back from kernel
      const [cpuRaw, weightRaw, memHighRaw, memMaxRaw, swapRaw, pidsRaw] = await Promise.all([
        read(`${this.cgroupfsBaseDir}/cpu.max`),
        readNum(`${this.cgroupfsBaseDir}/cpu.weight`),
        readNum(`${this.cgroupfsBaseDir}/memory.high`),
        readNum(`${this.cgroupfsBaseDir}/memory.max`),
        readNum(`${this.cgroupfsBaseDir}/memory.swap.max`),
        readNum(`${this.cgroupfsBaseDir}/pids.max`),
      ]);
      const readCpu = parseCpuMax(cpuRaw);
      return {
        appliedRevision: input.policyRevision,
        verified: (!caps.cpuQuotaSupported || readCpu != null) && (!caps.memoryMaxSupported || memMaxRaw != null),
        appliedAt: new Date().toISOString(),
        hierarchyPath: this.cgroupfsBaseDir,
        cpuQuotaMillicores: readCpu,
        cpuWeight: weightRaw,
        memoryHighBytes: memHighRaw,
        memoryMaxBytes: memMaxRaw,
        memorySwapMaxBytes: swapRaw,
        diskReadBps: input.maxDiskReadBps,
        diskWriteBps: input.maxDiskWriteBps,
        pidsMax: pidsRaw,
        unsupportedControls,
        error: null,
      };
    } catch (err) {
      return {
        appliedRevision: input.policyRevision,
        verified: false,
        appliedAt: new Date().toISOString(),
        hierarchyPath: this.cgroupfsBaseDir,
        cpuQuotaMillicores: null,
        cpuWeight: null,
        memoryHighBytes: null,
        memoryMaxBytes: null,
        memorySwapMaxBytes: null,
        diskReadBps: null,
        diskWriteBps: null,
        pidsMax: null,
        unsupportedControls,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Dynamically throttle or restore parent compute CPU quota (used by autonomous Protection Engine). */
  async adjustParentCpuQuota(millicores: number): Promise<boolean> {
    const caps = await detectComputeCapabilities();
    if (caps.cgroupsVersion !== 'v2') return false;
    const clamped = Math.max(50, Math.round(millicores));

    if (caps.cgroupHierarchy === 'systemd_slice') {
      const res = await hostCmd(
        ['systemctl', 'set-property', '--runtime', this.systemdSliceName, `CPUQuota=${formatCpuQuotaPct(clamped)}`],
        4_000,
      );
      return res.code === 0;
    }

    if (caps.cgroupHierarchy === 'cgroupfs_v2' && (await exists(this.cgroupfsBaseDir))) {
      const periodUs = 100_000;
      const quotaUs = Math.max(5_000, Math.round((clamped / 1000) * periodUs));
      await writeFile(`${this.cgroupfsBaseDir}/cpu.max`, `${quotaUs} ${periodUs}\n`);
      return true;
    }

    return false;
  }

  /** Dynamically adjust CPU quota of a running allocation cgroup/unit (used for dynamic throttling & verification). */
  async adjustAllocationCpuQuota(opts: {
    cgroupPath?: string | null;
    systemdUnit?: string | null;
    cpuMillicores: number;
  }): Promise<number | null> {
    const clamped = Math.max(50, Math.round(opts.cpuMillicores));
    if (opts.systemdUnit) {
      await hostCmd(
        ['systemctl', 'set-property', '--runtime', opts.systemdUnit, `CPUQuota=${formatCpuQuotaPct(clamped)}`],
        4_000,
      );
    }
    if (opts.cgroupPath && (await exists(`${opts.cgroupPath}/cpu.max`))) {
      const periodUs = 100_000;
      const quotaUs = Math.max(5_000, Math.round((clamped / 1000) * periodUs));
      await writeFile(`${opts.cgroupPath}/cpu.max`, `${quotaUs} ${periodUs}\n`).catch(() => undefined);
      return parseCpuMax(await read(`${opts.cgroupPath}/cpu.max`));
    }
    return null;
  }

  /** Create a direct cgroupfs v2 leaf directory for an allocation and apply limits before spawning work. */
  async createLeafCgroup(input: AllocationLimitsInput, parentDir: string): Promise<{
    cgroupPath: string;
    appliedCpuMillicores: number | null;
    appliedMemoryMaxBytes: number | null;
    appliedMemoryHighBytes: number | null;
    appliedPidsMax: number | null;
  }> {
    await this.ensureCgroupfsDir(parentDir);
    const leaf = join(parentDir, `alloc-${input.allocationId}`);
    await mkdir(leaf, { recursive: true });

    const periodUs = 100_000;
    const quotaUs = Math.max(5_000, Math.round((input.cpuMillicores / 1000) * periodUs));
    const memMax = Math.max(16 * 1024 * 1024, input.memoryMaxBytes);
    const memHigh = Math.max(12 * 1024 * 1024, input.memoryHighBytes ?? Math.floor(memMax * 0.85));
    const pidsMax = Math.max(2, input.pidsLimit);

    await writeFile(`${leaf}/cpu.max`, `${quotaUs} ${periodUs}\n`).catch(() => undefined);
    await writeFile(`${leaf}/cpu.weight`, '50\n').catch(() => undefined);
    await writeFile(`${leaf}/memory.high`, `${memHigh}\n`).catch(() => undefined);
    await writeFile(`${leaf}/memory.max`, `${memMax}\n`).catch(() => undefined);
    await writeFile(`${leaf}/memory.swap.max`, '0\n').catch(() => undefined);
    await writeFile(`${leaf}/memory.oom.group`, '1\n').catch(() => undefined);
    await writeFile(`${leaf}/pids.max`, `${pidsMax}\n`).catch(() => undefined);

    if (input.diskReadBps || input.diskWriteBps) {
      const majMin = await resolveBlockMajorMinor(input.storagePath ?? '/var/lib/servix/compute');
      if (majMin) {
        const parts = [majMin];
        if (input.diskReadBps) parts.push(`rbps=${input.diskReadBps}`);
        if (input.diskWriteBps) parts.push(`wbps=${input.diskWriteBps}`);
        await writeFile(`${leaf}/io.max`, `${parts.join(' ')}\n`).catch(() => undefined);
      }
    }

    const [cpuRaw, memMaxRead, memHighRead, pidsRead] = await Promise.all([
      read(`${leaf}/cpu.max`),
      readNum(`${leaf}/memory.max`),
      readNum(`${leaf}/memory.high`),
      readNum(`${leaf}/pids.max`),
    ]);

    return {
      cgroupPath: leaf,
      appliedCpuMillicores: parseCpuMax(cpuRaw),
      appliedMemoryMaxBytes: memMaxRead,
      appliedMemoryHighBytes: memHighRead,
      appliedPidsMax: pidsRead,
    };
  }

  /** Read live kernel statistics from a cgroup v2 directory. */
  async readStats(cgroupDir: string): Promise<CgroupStatsSnapshot> {
    const [cpuStat, memCurr, memPeak, memEvents, pidsCurr, ioStat] = await Promise.all([
      read(`${cgroupDir}/cpu.stat`),
      readNum(`${cgroupDir}/memory.current`),
      readNum(`${cgroupDir}/memory.peak`),
      read(`${cgroupDir}/memory.events`),
      readNum(`${cgroupDir}/pids.current`),
      read(`${cgroupDir}/io.stat`),
    ]);

    const numField = (src: string | null, k: string): number | null => {
      if (!src) return null;
      const m = new RegExp(`^${k}\\s+(\\d+)`, 'm').exec(src);
      return m ? Number(m[1]) : null;
    };

    let ioReadBytes: number | null = null;
    let ioWriteBytes: number | null = null;
    if (ioStat) {
      let r = 0;
      let w = 0;
      let any = false;
      for (const line of ioStat.split('\n')) {
        const rmMatch = /rbytes=(\d+)/.exec(line);
        const wmMatch = /wbytes=(\d+)/.exec(line);
        if (rmMatch) {
          r += Number(rmMatch[1]);
          any = true;
        }
        if (wmMatch) {
          w += Number(wmMatch[1]);
          any = true;
        }
      }
      if (any) {
        ioReadBytes = r;
        ioWriteBytes = w;
      }
    }

    return {
      cpuUsageUsec: numField(cpuStat, 'usage_usec'),
      cpuNrThrottled: numField(cpuStat, 'nr_throttled'),
      cpuThrottledUsec: numField(cpuStat, 'throttled_usec'),
      memoryCurrentBytes: memCurr,
      memoryPeakBytes: memPeak,
      memoryHighEvents: numField(memEvents, 'high') ?? 0,
      memoryMaxEvents: numField(memEvents, 'max') ?? 0,
      memoryOomEvents: numField(memEvents, 'oom') ?? 0,
      memoryOomKillEvents: numField(memEvents, 'oom_kill') ?? 0,
      pidsCurrent: pidsCurr,
      ioReadBytes,
      ioWriteBytes,
    };
  }

  /** Terminate every process inside a leaf cgroup / systemd unit and verify removal. */
  async killAndRemoveAllocation(opts: {
    cgroupPath?: string | null;
    systemdUnit?: string | null;
  }): Promise<{ killed: boolean; remainingPids: number }> {
    if (opts.systemdUnit) {
      await hostCmd(['systemctl', 'stop', opts.systemdUnit], 4_000).catch(() => undefined);
    }

    if (opts.cgroupPath && !(await pathAbsent(opts.cgroupPath))) {
      // Linux cgroup v2 `cgroup.kill` kills all processes atomically when supported (kernel >= 5.14)
      if (await exists(`${opts.cgroupPath}/cgroup.kill`)) {
        await writeFile(`${opts.cgroupPath}/cgroup.kill`, '1\n').catch(() => undefined);
      } else {
        const procs = (await readFile(`${opts.cgroupPath}/cgroup.procs`, 'utf8').catch(() => '')).trim().split(/\s+/).filter(Boolean);
        for (const pidStr of procs) {
          const pid = Number(pidStr);
          if (Number.isInteger(pid) && pid > 1) {
            try {
              process.kill(pid, 'SIGKILL');
            } catch {
              /* already gone */
            }
          }
        }
      }

      // Briefly wait for kernel to reap PIDs before rmdir
      const deadline = Date.now() + 2_000;
      let remaining = 0;
      while (Date.now() < deadline) {
        const procs = (await readFile(`${opts.cgroupPath}/cgroup.procs`, 'utf8').catch(() => '')).trim();
        if (!procs) {
          remaining = 0;
          break;
        }
        remaining = procs.split(/\s+/).length;
        await new Promise((r) => setTimeout(r, 50));
      }

      await rm(opts.cgroupPath, { recursive: false, force: true }).catch(async () => {
        const { rmdir } = await import('node:fs/promises');
        await rmdir(opts.cgroupPath!).catch(() => undefined);
      });

      return { killed: remaining === 0 && await pathAbsent(opts.cgroupPath), remainingPids: remaining };
    }

    return { killed: true, remainingPids: 0 };
  }

  /** Discover any live Servix-managed cgroups or systemd units (for startup crash reconciliation). */
  async listManagedAllocations(): Promise<{ allocationId: string; cgroupPath: string; pids: number[] }[]> {
    const out: { allocationId: string; cgroupPath: string; pids: number[] }[] = [];
    const caps = await detectComputeCapabilities();
    const candidates = [
      await this.resolveParentCgroupDir(caps),
      this.cgroupfsBaseDir,
    ].filter((v): v is string => Boolean(v));

    const seen = new Set<string>();
    for (const base of candidates) {
      if (seen.has(base)) continue;
      seen.add(base);
      const entries = await inspectCgroupEntry(base, () => readdir(base));
      if (!entries) continue;
      for (const entry of entries) {
        if (!entry.startsWith('alloc-') && !entry.startsWith('servix-compute-')) continue;
        const full = join(base, entry);
        const st = await inspectCgroupEntry(full, () => stat(full));
        if (!st?.isDirectory()) continue;
        const procsRaw = await read(`${full}/cgroup.procs`);
        const pids = (procsRaw ?? '')
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .map(Number)
          .filter((n) => Number.isInteger(n) && n > 1);
        const allocId = entry.replace(/^alloc-/, '').replace(/^servix-compute-/, '').replace(/\.scope$/, '');
        out.push({ allocationId: allocId, cgroupPath: full, pids });
      }
    }
    return out;
  }
}

function parseSystemdShow(out: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of out.split('\n')) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    map[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return map;
}

function parseSystemdDurationToMillicores(raw: string | undefined): number | null {
  if (!raw || raw === 'infinity') return null;
  const trimmed = raw.trim();
  if (trimmed.endsWith('ms')) {
    const ms = Number(trimmed.slice(0, -2));
    return Number.isFinite(ms) ? Math.round(ms) : null;
  }
  if (trimmed.endsWith('s')) {
    const sec = Number(trimmed.slice(0, -1));
    return Number.isFinite(sec) ? Math.round(sec * 1000) : null;
  }
  if (trimmed.endsWith('us')) {
    const us = Number(trimmed.slice(0, -2));
    return Number.isFinite(us) ? Math.round(us / 1000) : null;
  }
  return null;
}

function parseSystemdBytes(raw: string | undefined): number | null {
  if (!raw || raw === 'infinity') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
