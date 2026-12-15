// Author: RAUSHAN KUMAR CHAUDHARY
import { access, stat } from 'node:fs/promises';
import type { ComputeEnforcementCapabilities } from '@servix/types';
import { dockerGet } from '../../collectors/docker.js';
import { env } from '../../env.js';
import { read, run } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';

const exists = (p: string) => access(p).then(() => true, () => false);

export interface HostCgroupLimits {
  quotaMillicores: number | null;
  affinityCpus: string | null;
  memoryLimitBytes: number | null;
}

/** Resolve the hierarchy without probing Docker, hypervisors or storage on each protection tick. */
export async function detectCgroupHierarchy() {
  const unsupportedReasons: string[] = [];

  const v2ControllersRaw = await read('/sys/fs/cgroup/cgroup.controllers');
  const hasV2Root = v2ControllersRaw !== null;
  const hasV1Memory = await exists('/sys/fs/cgroup/memory/memory.limit_in_bytes');
  const cgroupsVersion: ComputeEnforcementCapabilities['cgroupsVersion'] = hasV2Root && hasV1Memory
    ? 'hybrid'
    : hasV2Root
      ? 'v2'
      : hasV1Memory
        ? 'v1'
        : 'none';

  const delegatedControllers = (v2ControllersRaw ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const systemdDir = (await exists('/run/systemd/system')) || (await exists(`${env.hostRoot}/run/systemd/system`));
  let systemdVersion: string | null = null;
  if (systemdDir) {
    const out = await run('systemctl', ['--version'], 2_000);
    const firstLine = out?.split('\n')[0]?.trim();
    const match = firstLine ? /systemd\s+(\d+(?:\.\d+)?)/.exec(firstLine) : null;
    systemdVersion = match?.[1] ?? firstLine ?? null;
  }

  let cgroupHierarchy: ComputeEnforcementCapabilities['cgroupHierarchy'] = 'unsupported';
  let sliceName: string | null = null;
  if (cgroupsVersion === 'v2') {
    if (systemdDir && systemdVersion) {
      cgroupHierarchy = 'systemd_slice';
      sliceName = 'servix-compute.slice';
    } else {
      try {
        const st = await stat('/sys/fs/cgroup');
        if (st.isDirectory()) {
          cgroupHierarchy = 'cgroupfs_v2';
          sliceName = '/servix-compute';
        }
      } catch {
        unsupportedReasons.push('cgroup_fs_unreadable');
      }
    }
  } else {
    unsupportedReasons.push(
      cgroupsVersion === 'none'
        ? 'cgroups_unavailable'
        : `cgroups_${cgroupsVersion}_unified_v2_required`,
    );
  }

  return { cgroupsVersion, systemdDir, systemdVersion, cgroupHierarchy, sliceName, delegatedControllers, unsupportedReasons };
}

/** Detect cgroups v2 unified hierarchy, available controllers, systemd, PSI, Docker, KVM/libvirt, and optional Incus. */
export async function detectComputeCapabilities(): Promise<ComputeEnforcementCapabilities> {
  const { cgroupsVersion, systemdDir, systemdVersion, cgroupHierarchy, sliceName, delegatedControllers, unsupportedReasons } = await detectCgroupHierarchy();
  const hasCtrl = (c: string) => cgroupsVersion === 'v2' && delegatedControllers.includes(c);
  const cpuQuotaSupported = hasCtrl('cpu');
  const cpuWeightSupported = hasCtrl('cpu');
  const cpusetSupported = hasCtrl('cpuset');
  const memoryMaxSupported = hasCtrl('memory');
  const memoryHighSupported = hasCtrl('memory');
  const memorySwapMaxSupported = hasCtrl('memory') && (await exists('/sys/fs/cgroup/memory.stat'));
  const ioMaxSupported = hasCtrl('io');
  const pidsMaxSupported = hasCtrl('pids');

  if (!cpuQuotaSupported) unsupportedReasons.push('cpu_controller_unavailable');
  if (!memoryMaxSupported) unsupportedReasons.push('memory_controller_unavailable');
  if (!ioMaxSupported) unsupportedReasons.push('io_controller_unavailable');
  if (!pidsMaxSupported) unsupportedReasons.push('pids_controller_unavailable');

  const [psiCpu, psiMem, psiIo] = await Promise.all([
    exists('/proc/pressure/cpu'),
    exists('/proc/pressure/memory'),
    exists('/proc/pressure/io'),
  ]);
  const psiSupported = psiCpu && psiMem && psiIo;
  if (!psiSupported) unsupportedReasons.push('psi_unavailable');

  // The default Engine socket already returns the driver. Keep the host CLI
  // fallback for custom sockets and older daemons without this field.
  const docker = await dockerGet<{ CgroupDriver?: string }>('/info');
  const dockerAvailable = Boolean(docker);
  let dockerCgroupDriver = env.dockerSocket === '/var/run/docker.sock' ? docker?.CgroupDriver || null : null;
  if (dockerAvailable && !dockerCgroupDriver) {
    const dInfo = await hostCmd(['docker', 'info', '--format', '{{.CgroupDriver}}'], 3_000);
    if (dInfo.code === 0 && dInfo.out.trim()) {
      dockerCgroupDriver = dInfo.out.trim();
    }
  }
  const dockerIsolationSupported = dockerAvailable && cgroupsVersion === 'v2';

  const kvmAvailable = (await exists('/dev/kvm')) || (await exists(`${env.hostRoot}/dev/kvm`));
  const libvirtAvailable =
    (await exists('/var/run/libvirt/libvirt-sock')) ||
    (await exists(`${env.hostRoot}/var/run/libvirt/libvirt-sock`)) ||
    (await exists('/run/libvirt/libvirt-sock'));
  const incusAvailable =
    (await exists('/var/lib/incus/unix.socket')) ||
    (await exists(`${env.hostRoot}/var/lib/incus/unix.socket`));
  const criuAvailable = (await hostCmd(['which', 'criu'], 2_000)).code === 0;
  const haproxyAvailable = (await hostCmd(['which', 'haproxy'], 2_000)).code === 0;

  // Check if project/filesystem quotas are supported via repquota/xfs_quota or mount options
  const mountsRaw = (await read('/proc/1/mountinfo')) ?? '';
  const storageQuotaSupported = /\b(prjquota|usrquota|grpquota|quota)\b/.test(mountsRaw);
  if (!storageQuotaSupported) unsupportedReasons.push('filesystem_hard_quota_not_enabled');
  if (!criuAvailable) unsupportedReasons.push('criu_checkpoint_unavailable');
  if (!haproxyAvailable) unsupportedReasons.push('haproxy_binary_unavailable');

  const restrictedHostSupported = cgroupsVersion === 'v2' && (cpuQuotaSupported || memoryMaxSupported || pidsMaxSupported);
  if (!restrictedHostSupported) unsupportedReasons.push('host_cgroup_enforcement_unavailable');

  unsupportedReasons.push('network_bandwidth_enforcement_not_enabled');
  unsupportedReasons.push('gpu_runtime_attachment_unvalidated');

  return {
    cgroupsVersion,
    systemdAvailable: Boolean(systemdDir && systemdVersion),
    systemdVersion,
    cgroupHierarchy,
    sliceName,
    delegatedControllers,
    cpuQuotaSupported,
    cpuWeightSupported,
    cpusetSupported,
    memoryMaxSupported,
    memoryHighSupported,
    memorySwapMaxSupported,
    ioMaxSupported,
    pidsMaxSupported,
    psiSupported,
    storageQuotaSupported,
    networkBandwidthSupported: false,
    restrictedHostSupported,
    dockerAvailable,
    dockerCgroupDriver,
    dockerIsolationSupported,
    kvmAvailable,
    libvirtAvailable,
    incusAvailable,
    criuAvailable,
    haproxyAvailable,
    unsupportedReasons: [...new Set(unsupportedReasons)],
  };
}

/** Read any pre-existing host/container cgroup v2 CPU or memory ceilings affecting effective capacity. */
export async function readHostCgroupLimits(): Promise<HostCgroupLimits> {
  let quotaMillicores: number | null = null;
  const cpuMax = (await read('/sys/fs/cgroup/cpu.max'))?.trim();
  if (cpuMax) {
    const [quotaStr, periodStr] = cpuMax.split(/\s+/);
    const quota = Number(quotaStr);
    const period = Number(periodStr);
    if (quotaStr !== 'max' && Number.isFinite(quota) && quota > 0 && Number.isFinite(period) && period > 0) {
      quotaMillicores = Math.max(1, Math.round((quota / period) * 1000));
    }
  }

  const affinityCpus = (await read('/sys/fs/cgroup/cpuset.cpus.effective'))?.trim() || null;

  let memoryLimitBytes: number | null = null;
  const memMax = (await read('/sys/fs/cgroup/memory.max'))?.trim();
  if (memMax && memMax !== 'max') {
    const parsed = Number(memMax);
    if (Number.isFinite(parsed) && parsed > 0) {
      memoryLimitBytes = parsed;
    }
  }

  return { quotaMillicores, affinityCpus, memoryLimitBytes };
}
