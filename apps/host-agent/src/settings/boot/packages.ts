// Author: RAUSHAN KUMAR CHAUDHARY
import type { AvailableKernel } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostWhich } from '../../host-fs.js';

/**
 * Kernel packages per package manager: which package owns an installed
 * kernel, which kernels can be installed, and the install/remove commands.
 */
export interface KernelPackages {
  key: string;
  owner(file: string): Promise<string | null>;
  available(flavor: string): Promise<AvailableKernel[]>;
  install(pkg: string): string[];
  remove(pkg: string): string[];
  /** Refresh the index before installing. */
  refresh: string[] | null;
}

const firstLine = (s: string) => s.trim().split('\n')[0]?.trim() || null;

const apt: KernelPackages = {
  key: 'apt',
  async owner(file) {
    const r = await hostCmd(['dpkg-query', '-S', file]);
    return r.code === 0 ? (firstLine(r.out)?.split(':')[0] ?? null) : null;
  },
  async available(flavor) {
    const suffix = flavor ? flavor.replace(/[^a-z0-9-]/gi, '') : 'generic';
    const r = await hostCmd(['sh', '-c', `apt-cache search --names-only '^linux-image-[0-9].*-${suffix}$' | cut -d' ' -f1; echo @@; dpkg-query -W -f='\${Package} \${Status}\\n' 'linux-image-*' 2>/dev/null | grep ' installed$' | cut -d' ' -f1`], 60_000);
    const [avail = '', inst = ''] = r.out.split('@@');
    const installed = new Set(inst.split('\n').map((s) => s.trim()).filter(Boolean));
    return avail
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((p) => ({ package: p, version: p.replace(/^linux-image-/, ''), installed: installed.has(p) }));
  },
  install: (p) => ['env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'install', '-y', '-q', p],
  // Every package of that kernel version goes together. Removing linux-image-<v> alone makes apt install
  // linux-image-unsigned-<v> in its place (the modules package still needs an image), and the kernel stays.
  remove: (p) => [
    'sh',
    '-c',
    'v=${1#linux-image-}; v=${v#unsigned-}; pk=$(dpkg-query -W -f=\'${Package} ${db:Status-Abbrev}\\n\' "linux-*-$v" 2>/dev/null | awk \'$2 ~ /^i/ {print $1}\' | grep -E "^linux-(image|image-unsigned|modules|modules-extra|main-modules-[a-z0-9]+|headers)-$v\\$"); [ -n "$pk" ] || pk=$1; DEBIAN_FRONTEND=noninteractive apt-get remove -y -q --purge $pk',
    'sh',
    p,
  ],
  refresh: ['env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'update', '-q'],
};

const rpmOwner = async (file: string) => {
  const r = await hostCmd(['rpm', '-qf', file]);
  return r.code === 0 && !/not owned/.test(r.out) ? firstLine(r.out) : null;
};

const dnfLike = (bin: string): KernelPackages => ({
  key: bin,
  owner: rpmOwner,
  async available() {
    const r = await hostCmd([bin, '-q', 'list', '--showduplicates', 'kernel'], 120_000);
    const out: AvailableKernel[] = [];
    let section = '';
    for (const line of r.out.split('\n')) {
      if (/^Installed/i.test(line)) section = 'installed';
      else if (/^Available/i.test(line)) section = 'available';
      const m = /^kernel\.(\S+)\s+(\S+)\s+\S+/.exec(line.trim());
      if (m) out.push({ package: `kernel-${m[2]!.replace(/^\d+:/, '')}`, version: `${m[2]!.replace(/^\d+:/, '')}.${m[1]}`, installed: section === 'installed' });
    }
    return [...new Map(out.map((k) => [k.package, k])).values()];
  },
  install: (p) => [bin, 'install', '-y', '-q', p],
  remove: (p) => [bin, 'remove', '-y', '-q', p],
  refresh: null,
});

const zypper: KernelPackages = {
  key: 'zypper',
  owner: rpmOwner,
  async available() {
    const r = await hostCmd(['zypper', '-q', '--no-refresh', 'se', '-s', '--match-exact', 'kernel-default'], 120_000);
    return r.out
      .split('\n')
      .map((l) => l.split('|').map((s) => s.trim()))
      .filter((c) => c[1] === 'kernel-default' && c[3])
      .map((c) => ({ package: `kernel-default-${c[3]}`, version: c[3]!, installed: /^i/.test(c[0] ?? '') }));
  },
  install: (p) => ['zypper', '-n', 'in', p],
  remove: (p) => ['zypper', '-n', 'rm', p],
  refresh: ['zypper', '-n', 'refresh'],
};

const pacman: KernelPackages = {
  key: 'pacman',
  async owner(file) {
    const r = await hostCmd(['pacman', '-Qqo', file]);
    return r.code === 0 ? firstLine(r.out) : null;
  },
  async available() {
    const names = ['linux', 'linux-lts', 'linux-zen', 'linux-hardened'];
    const [info, inst] = await Promise.all([hostCmd(['pacman', '-Si', ...names], 60_000), hostCmd(['pacman', '-Qq', ...names])]);
    const installed = new Set(inst.out.split('\n').map((s) => s.trim()));
    return [...info.out.matchAll(/^Name\s*:\s*(\S+)[\s\S]*?^Version\s*:\s*(\S+)/gm)].map((m) => ({ package: m[1]!, version: m[2]!, installed: installed.has(m[1]!) }));
  },
  install: (p) => ['pacman', '-S', '--noconfirm', '--needed', p],
  remove: (p) => ['pacman', '-R', '--noconfirm', p],
  refresh: ['pacman', '-Sy', '--noconfirm'],
};

/** The host's package manager for kernels, or null (Unraid, Alpine, NixOS… manage kernels differently). */
export async function kernelPackages(): Promise<KernelPackages | null> {
  const bin = await hostWhich('apt-get', 'dnf', 'yum', 'zypper', 'pacman');
  if (bin === 'apt-get') return apt;
  if (bin === 'dnf' || bin === 'yum') return dnfLike(bin);
  if (bin === 'zypper') return zypper;
  if (bin === 'pacman') return pacman;
  return null;
}
