// Author: RAUSHAN KUMAR CHAUDHARY
import type { KernelHardware, KernelInfo, KernelModule } from '@servix/types';
import { detectOs } from '../../collectors/system.js';
import { list, read, run } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { bootMode, secureBoot } from './firmware.js';

/** "x86_64-linux-gnu-gcc-13 (Ubuntu 13.2.0-23ubuntu4) 13.2.0" → "gcc (Ubuntu 13.2.0)". */
export function compilerOf(procVersion: string): string | null {
  const raw = /\)\s+\((.+?)(?:,\s*GNU ld|\)\s+#)/.exec(procVersion)?.[1];
  if (!raw) return null;
  const name = /clang/i.test(raw) ? 'clang' : /gcc/i.test(raw) ? 'gcc' : raw.split(/\s/)[0]!;
  const version = /(\d+\.\d+(?:\.\d+)?)\)?\s*$/.exec(raw)?.[1] ?? /(\d+\.\d+(?:\.\d+)?)/.exec(raw)?.[1] ?? '';
  const distro = /\(([A-Za-z][A-Za-z ]*?)\s[\d.]/.exec(raw)?.[1];
  return distro ? `${name} (${distro} ${version})` : `${name} ${version}`.trim();
}

/** "#31-Ubuntu SMP PREEMPT_DYNAMIC Sat Apr 20 00:40:06 UTC 2024" → ISO date. */
export function buildDateOf(kernelVersion: string): string | null {
  const m = /(\w{3})\s+(\w{3})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\s+(?:(\w+)\s+)?(\d{4})\s*$/.exec(kernelVersion);
  if (!m) return null;
  const d = new Date(`${m[2]} ${m[3]} ${m[6]} ${m[4]} ${m[5] === 'UTC' || !m[5] ? 'UTC' : ''}`.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function featuresOf(kernelVersion: string, arch: string, uefi: boolean): string[] {
  const f: string[] = [];
  const preempt = /\b(PREEMPT_RT|PREEMPT_DYNAMIC|PREEMPT)\b/.exec(kernelVersion)?.[1];
  if (preempt) f.push(preempt === 'PREEMPT_DYNAMIC' ? 'PREEMPT' : preempt);
  if (/\bSMP\b/.test(kernelVersion)) f.push('SMP');
  f.push(/64/.test(arch) ? '64-bit' : '32-bit');
  if (uefi) f.push('UEFI');
  return f;
}

export async function loadedModules(): Promise<KernelModule[]> {
  const t = (await read('/proc/modules')) ?? '';
  return t
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [name = '', size = '0', instances = '0', deps = '-'] = line.split(/\s+/);
      return { name, size: Number(size), instances: Number(instances), usedBy: deps === '-' ? [] : deps.split(',').filter(Boolean) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function hardware(): Promise<KernelHardware> {
  const cpuinfo = (await read('/proc/cpuinfo')) ?? '';
  const field = (k: string) => new RegExp(`^${k}\\s*:\\s*(.+)$`, 'm').exec(cpuinfo)?.[1]?.trim() ?? null;
  const flags = new Set((field('flags') ?? field('Features') ?? '').split(/\s+/));
  const groups = (await list('/sys/kernel/iommu_groups')).length;
  const kvm = (await read('/proc/modules'))?.includes('kvm ') || (await hostCmd(['test', '-e', '/dev/kvm'])).code === 0;
  const virtualization = flags.has('vmx') ? 'VT-x' : flags.has('svm') ? 'AMD-V' : null;
  const sb = await secureBoot();
  return {
    cpu: field('model name') ?? field('Model') ?? field('Hardware') ?? 'Unknown CPU',
    vendor: field('vendor_id') ?? field('CPU implementer') ?? 'unknown',
    virtualization,
    iommu: groups > 0,
    iommuGroups: groups,
    microcode: field('microcode'),
    kvm,
    checks: [
      { label: 'CPU virtualization', ok: !!virtualization, value: virtualization ?? 'Not available' },
      { label: 'IOMMU (passthrough)', ok: groups > 0, value: groups > 0 ? `${groups} groups` : 'Off' },
      { label: 'KVM', ok: kvm, value: kvm ? 'Available' : 'Not loaded' },
      { label: 'NX / XD bit', ok: flags.has('nx'), value: flags.has('nx') ? 'Supported' : 'Not reported' },
      { label: 'AES-NI', ok: flags.has('aes'), value: flags.has('aes') ? 'Supported' : 'Not reported' },
      { label: 'AVX2', ok: flags.has('avx2'), value: flags.has('avx2') ? 'Supported' : 'Not reported' },
      { label: 'Secure Boot', ok: sb === true, value: sb == null ? 'Unknown' : sb ? 'Enabled' : 'Disabled' },
    ],
  };
}

export async function kernelInfo(): Promise<KernelInfo> {
  const [procVersion, osrelease, version, cmdline, os, uefi, modules, hw] = await Promise.all([
    read('/proc/version'),
    read('/proc/sys/kernel/osrelease'),
    read('/proc/sys/kernel/version'),
    read('/proc/cmdline'),
    detectOs(),
    bootMode(),
    loadedModules(),
    hardware(),
  ]);
  const arch = (await run('uname', ['-m']))?.trim() || process.arch;
  const line = cmdline ?? '';
  return {
    version: osrelease ?? 'unknown',
    osName: os.osName,
    arch,
    buildDate: buildDateOf(version ?? ''),
    compiler: compilerOf(procVersion ?? ''),
    cmdline: line,
    bootParams: line
      .split(/\s+/)
      .filter((t) => t && !/^(BOOT_IMAGE|root|initrd)=/.test(t) && t !== 'ro' && t !== 'rw')
      .join(' '),
    modulesLoaded: modules.length,
    features: featuresOf(version ?? '', arch, uefi === 'uefi'),
    hardware: hw,
  };
}
