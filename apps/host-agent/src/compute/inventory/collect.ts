import { statfs } from 'node:fs/promises';
import type {
  ComputeGpuInventory,
  ComputeNodeHardwareInventory,
  ComputeStoragePoolInventory,
} from '@servix/types';
import { cpuStatic, currentFrequency } from '../../collectors/cpu.js';
import { collectGpus } from '../../collectors/gpu.js';
import { readMeminfo } from '../../collectors/memory.js';
import { counters, defaultInterface, link } from '../../collectors/network.js';
import { cpuTemperature, readSensors } from '../../collectors/sensors.js';
import { collectSystem, loadAverage } from '../../collectors/system.js';
import { env } from '../../env.js';
import { host, read, readNum } from '../../fs-util.js';
import type { Overview } from '../../overview.js';
import type { Sampler } from '../../sampler.js';
import { detectComputeCapabilities, readHostCgroupLimits } from '../capabilities/detect.js';

export interface PsiSample {
  someAvg10: number | null;
  fullAvg10: number | null;
}

/** Parse Linux Pressure Stall Information (/proc/pressure/{cpu,memory,io} or cgroup pressure). */
export async function readPsi(path: string): Promise<PsiSample> {
  const raw = await read(path);
  if (!raw) return { someAvg10: null, fullAvg10: null };
  const someMatch = /^some\s+avg10=([\d.]+)/m.exec(raw);
  const fullMatch = /^full\s+avg10=([\d.]+)/m.exec(raw);
  return {
    someAvg10: someMatch ? Number(someMatch[1]) : null,
    fullAvg10: fullMatch ? Number(fullMatch[1]) : null,
  };
}

function countCpusetList(spec: string | null): number | null {
  if (!spec) return null;
  let total = 0;
  for (const part of spec.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const range = /^(\d+)-(\d+)$/.exec(trimmed);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      if (b >= a) total += b - a + 1;
    } else if (/^\d+$/.test(trimmed)) {
      total += 1;
    }
  }
  return total > 0 ? total : null;
}

const SKIP_FS = new Set([
  'proc',
  'sysfs',
  'devtmpfs',
  'devpts',
  'tmpfs',
  'cgroup',
  'cgroup2',
  'pstore',
  'bpf',
  'tracefs',
  'debugfs',
  'securityfs',
  'fusectl',
  'configfs',
  'hugetlbfs',
  'mqueue',
  'autofs',
  'overlay',
  'squashfs',
  'nsfs',
  'ramfs',
  'efivarfs',
]);

/** Collect deduplicated storage pools from /proc/1/mountinfo (never double-counting same filesystem). */
async function collectStoragePools(
  approvedPaths: readonly string[],
  diskKinds: Map<string, 'nvme' | 'ssd' | 'hdd' | 'usb' | 'other'>,
  sharedDirBytes: number,
): Promise<ComputeStoragePoolInventory[]> {
  const raw = (await read('/proc/1/mountinfo')) ?? '';
  const seenFs = new Set<string>();
  const pools: ComputeStoragePoolInventory[] = [];

  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    const [pre, post] = line.split(' - ');
    if (!pre || !post) continue;
    const preFields = pre.split(' ');
    const postFields = post.split(' ');
    const devMajMin = preFields[2] ?? '';
    const rootSubdir = preFields[3] ?? '/';
    const mountPoint = (preFields[4] ?? '').replace(/\\040/g, ' ');
    const mountOpts = preFields[5] ?? '';
    const fsType = postFields[0] ?? '';
    const sourceDev = postFields[1] ?? '';

    if (!mountPoint || rootSubdir !== '/' || SKIP_FS.has(fsType)) continue;
    if (mountPoint.startsWith('/proc') || mountPoint.startsWith('/sys') || mountPoint.startsWith('/dev') || mountPoint.startsWith('/run')) {
      continue;
    }

    const fsId = devMajMin || sourceDev || mountPoint;
    if (seenFs.has(fsId)) continue;

    try {
      const s = await statfs(host(mountPoint));
      const totalBytes = s.blocks * s.bsize;
      const availableBytes = s.bavail * s.bsize;
      if (totalBytes <= 0) continue;
      seenFs.add(fsId);

      const usedBytes = Math.max(0, (s.blocks - s.bfree) * s.bsize);
      const devBase = sourceDev.replace(/^\/dev\//, '').replace(/p?\d+$/, '');
      const diskKind = diskKinds.get(devBase) ?? 'other';
      const quotaSupported = /\b(prjquota|usrquota|grpquota|quota)\b/.test(mountOpts) || /\b(prjquota|usrquota|grpquota|quota)\b/.test(post);
      const approved = approvedPaths.some((ap) => ap === mountPoint || (mountPoint === '/' ? ap.startsWith('/var/lib/servix') || ap.startsWith('/tmp/servix') : ap.startsWith(`${mountPoint}/`)));

      pools.push({
        id: `${fsType}:${fsId}`,
        mountPoint,
        device: sourceDev || fsId,
        fsId,
        fsType,
        diskKind,
        totalBytes,
        availableBytes,
        usedBytes,
        sharedUsageBytes: approved ? sharedDirBytes : 0,
        readBps: null,
        writeBps: null,
        quotaSupported,
        quotaMechanism: quotaSupported ? `${fsType}-quota` : null,
        approved,
      });
    } catch {
      // Unreachable mount point; omit safely.
    }
  }

  return pools.sort((a, b) => a.mountPoint.localeCompare(b.mountPoint));
}

export class ComputeInventoryCollector {
  private prevSharedCpu: { at: number; usageUsec: number } | null = null;
  private sharedCpuMillicores = 0;

  constructor(
    private readonly overview: Overview,
    private readonly sampler: Sampler,
  ) {}

  /** Sample CPU usage_usec & memory.current from the Servix-managed compute hierarchy, if present. */
  async sampleSharedUsage(cgroupDir: string | null): Promise<{ cpuMillicores: number; memoryBytes: number }> {
    if (!cgroupDir) {
      this.sharedCpuMillicores = 0;
      return { cpuMillicores: 0, memoryBytes: 0 };
    }

    const [cpuStatRaw, memCurrent] = await Promise.all([
      read(`${cgroupDir}/cpu.stat`),
      readNum(`${cgroupDir}/memory.current`),
    ]);

    const now = Date.now();
    const usageMatch = cpuStatRaw ? /^usage_usec\s+(\d+)/m.exec(cpuStatRaw) : null;
    if (usageMatch) {
      const usageUsec = Number(usageMatch[1]);
      if (this.prevSharedCpu && now > this.prevSharedCpu.at && usageUsec >= this.prevSharedCpu.usageUsec) {
        const dtMs = now - this.prevSharedCpu.at;
        const duMs = (usageUsec - this.prevSharedCpu.usageUsec) / 1000;
        this.sharedCpuMillicores = Math.max(0, Math.round((duMs / dtMs) * 1000));
      }
      this.prevSharedCpu = { at: now, usageUsec };
    } else {
      this.sharedCpuMillicores = 0;
      this.prevSharedCpu = null;
    }

    return {
      cpuMillicores: this.sharedCpuMillicores,
      memoryBytes: memCurrent ?? 0,
    };
  }

  async collect(opts?: {
    approvedStoragePaths?: string[];
    approvedGpuIds?: string[];
    sharedCgroupDir?: string | null;
    sharedStorageBytes?: number;
  }): Promise<ComputeNodeHardwareInventory> {
    const missingMetrics: string[] = [];

    const [
      system,
      cpuInfo,
      freq,
      load,
      sensors,
      mem,
      capabilities,
      cgroupLimits,
      psiCpu,
      psiMem,
      psiIo,
      rawGpus,
      iface,
      hostOverview,
    ] = await Promise.all([
      collectSystem(),
      cpuStatic(),
      currentFrequency(),
      loadAverage(),
      readSensors(),
      readMeminfo(),
      detectComputeCapabilities(),
      readHostCgroupLimits(),
      readPsi('/proc/pressure/cpu'),
      readPsi('/proc/pressure/memory'),
      readPsi('/proc/pressure/io'),
      collectGpus().catch(() => []),
      defaultInterface(),
      this.overview.build(),
    ]);

    const cpuTemp = cpuTemperature(sensors.temps);
    if (cpuTemp == null) missingMetrics.push('cpu_temperature');
    if (freq == null) missingMetrics.push('cpu_frequency');
    if (psiCpu.someAvg10 == null) missingMetrics.push('psi_cpu');
    if (psiMem.someAvg10 == null) missingMetrics.push('psi_memory');
    if (psiIo.someAvg10 == null) missingMetrics.push('psi_io');

    const cpusetCount = countCpusetList(cgroupLimits.affinityCpus);
    const logicalCpus = cpuInfo.threads || 1;
    const cpusetCapMillicores = cpusetCount != null ? Math.min(logicalCpus, cpusetCount) * 1000 : logicalCpus * 1000;
    const effectiveMillicores = cgroupLimits.quotaMillicores != null
      ? Math.min(cpusetCapMillicores, cgroupLimits.quotaMillicores)
      : cpusetCapMillicores;

    const cgroupDir =
      opts?.sharedCgroupDir ??
      (capabilities.cgroupHierarchy === 'systemd_slice'
        ? '/sys/fs/cgroup/servix.slice/servix-compute.slice'
        : capabilities.cgroupHierarchy === 'cgroupfs_v2'
          ? '/sys/fs/cgroup/servix-compute'
          : null);

    const shared = await this.sampleSharedUsage(cgroupDir);
    const totalUsedPct = Number.isFinite(this.sampler.cpu.pct) ? this.sampler.cpu.pct : null;
    if (totalUsedPct == null) missingMetrics.push('cpu_utilization');

    const totalUsedMillicores =
      totalUsedPct == null ? null : Math.round((effectiveMillicores * totalUsedPct) / 100);
    const nonSharedDemandMillicores =
      totalUsedMillicores == null ? null : Math.max(0, totalUsedMillicores - shared.cpuMillicores);

    const effectiveTotalMem =
      cgroupLimits.memoryLimitBytes != null ? Math.min(mem.total, cgroupLimits.memoryLimitBytes) : mem.total;
    if (mem.total <= 0) missingMetrics.push('memory_total');

    const diskKinds = new Map<string, 'nvme' | 'ssd' | 'hdd' | 'usb' | 'other'>();
    for (const d of hostOverview.disks) {
      diskKinds.set(d.name, d.kind);
    }
    const storagePools = await collectStoragePools(
      opts?.approvedStoragePaths ?? [],
      diskKinds,
      opts?.sharedStorageBytes ?? 0,
    );

    const approvedGpuSet = new Set(opts?.approvedGpuIds ?? []);
    const gpus: ComputeGpuInventory[] = rawGpus.map((g) => {
      const deviceId = `${g.vendor.toLowerCase()}-${g.index}`;
      return {
        index: g.index,
        deviceId,
        vendor: g.vendor,
        model: g.model,
        memoryTotalBytes: g.memoryTotalBytes,
        memoryUsedBytes: g.memoryUsedBytes,
        utilizationPct: g.utilizationPct,
        driverAvailable: g.utilizationPct != null || g.memoryTotalBytes != null,
        runtimeSupported: capabilities.dockerAvailable && g.vendor === 'NVIDIA',
        adminEligible: approvedGpuSet.has(deviceId),
      };
    });

    const linkInfo = iface ? await link(iface.name) : null;
    const netCounters = iface ? await counters(iface.name) : null;
    const linkSpeedBytesPerSec = linkInfo?.speedMbps ? (linkInfo.speedMbps * 1_000_000) / 8 : null;
    const netUtilPct =
      linkSpeedBytesPerSec && linkSpeedBytesPerSec > 0
        ? Math.min(100, Math.round(((this.sampler.rxRate + this.sampler.txRate) / linkSpeedBytesPerSec) * 1000) / 10)
        : null;

    const manufacturer = hostOverview.board.manufacturer ?? null;
    const memEventsRaw = await read('/sys/fs/cgroup/memory.events');
    const reclaimCountMatch = memEventsRaw ? /^high\s+(\d+)/m.exec(memEventsRaw) : null;

    return {
      collectedAt: new Date().toISOString(),
      staleAfterSec: 30,
      osName: system.osName,
      kernelVersion: system.kernel,
      arch: system.arch,
      servixVersion: env.version,
      computeProtocolVersion: '1.0',
      cpu: {
        manufacturer,
        model: cpuInfo.model,
        arch: system.arch,
        physicalCores: cpuInfo.cores,
        logicalProcessors: logicalCpus,
        effectiveMillicores,
        existingQuotaMillicores: cgroupLimits.quotaMillicores,
        existingAffinityCpus: cgroupLimits.affinityCpus,
        utilizationPct: totalUsedPct,
        sharedUsageMillicores: shared.cpuMillicores,
        nonSharedDemandMillicores,
        loadAverage: load,
        temperatureC: cpuTemp,
        frequencyMhz: freq,
        psiSomeAvg10: psiCpu.someAvg10,
        psiFullAvg10: psiCpu.fullAvg10,
      },
      memory: {
        totalBytes: effectiveTotalMem,
        availableBytes: Math.min(mem.available, effectiveTotalMem),
        usedBytes: Math.max(0, effectiveTotalMem - Math.min(mem.available, effectiveTotalMem)),
        existingLimitBytes: cgroupLimits.memoryLimitBytes,
        swapTotalBytes: mem.swapTotal,
        swapUsedBytes: Math.max(0, mem.swapTotal - mem.swapFree),
        sharedUsageBytes: shared.memoryBytes,
        psiSomeAvg10: psiMem.someAvg10,
        psiFullAvg10: psiMem.fullAvg10,
        reclaimEventsCount: reclaimCountMatch ? Number(reclaimCountMatch[1]) : null,
      },
      storagePools,
      gpus,
      network: {
        iface: iface?.name ?? null,
        linkSpeedMbps: linkInfo?.speedMbps ?? null,
        rxBps: netCounters ? Math.round(this.sampler.rxRate) : null,
        txBps: netCounters ? Math.round(this.sampler.txRate) : null,
        utilizationPct: netUtilPct,
        bandwidthEnforcementSupported: false,
      },
      capabilities,
      telemetryComplete: mem.total > 0 && totalUsedPct != null,
      missingMetrics,
    };
  }
}
