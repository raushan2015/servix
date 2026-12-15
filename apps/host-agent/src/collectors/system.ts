// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostSystem } from '@servix/types';
import { host, read, readNum, run } from '../fs-util.js';

type Family = HostSystem['osFamily'];

export function parseOsRelease(text: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of (text ?? '').split('\n')) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]!] = m[2]!.replace(/^["']|["']$/g, '');
  }
  return out;
}

const FAMILY: [RegExp, Family][] = [
  [/ubuntu/, 'ubuntu'],
  [/debian|raspbian/, 'debian'],
  [/fedora/, 'fedora'],
  [/rhel|centos|rocky|almalinux|ol\b/, 'rhel'],
  [/alpine/, 'alpine'],
  [/arch|manjaro|endeavouros/, 'arch'],
];

/**
 * Which OS the host runs, detected — never configured. Appliance distros are
 * recognised by their vendor files before falling back to /etc/os-release.
 */
export async function detectOs(): Promise<Pick<HostSystem, 'osName' | 'osVersion' | 'osFamily'>> {
  const unraid = await read(host('/etc/unraid-version'));
  if (unraid) {
    const v = /version="?([^"\n]+)/.exec(unraid)?.[1] ?? '';
    return { osName: `Unraid ${v}`.trim(), osVersion: v, osFamily: 'unraid' };
  }
  const os = parseOsRelease(await read(host('/etc/os-release')));
  const pve = await read(host('/etc/pve/.version')).then((t) => t ?? read(host('/usr/share/pve-manager/VERSION')));
  if (pve || (await read(host('/etc/apt/sources.list.d/pve-enterprise.list')))) {
    const v = pve ? (/"version"\s*:\s*"([^"]+)"/.exec(pve)?.[1] ?? pve.split('\n')[0]!) : '';
    return { osName: `Proxmox VE ${v}`.trim(), osVersion: v, osFamily: 'proxmox' };
  }
  const truenas = (await read(host('/etc/version'))) ?? '';
  if (/truenas/i.test(truenas) || /truenas/i.test(os.NAME ?? '')) return { osName: truenas || os.PRETTY_NAME || 'TrueNAS', osVersion: truenas.replace(/^\D+/, ''), osFamily: 'truenas' };
  const id = `${os.ID ?? ''} ${os.ID_LIKE ?? ''}`.toLowerCase();
  const family = FAMILY.find(([re]) => re.test(id))?.[1] ?? 'linux';
  return { osName: os.PRETTY_NAME || os.NAME || 'Linux', osVersion: os.VERSION_ID ?? '', osFamily: family };
}

/** Bare metal, VM or container, from DMI and the init process' cgroup. */
export async function detectPlatform(): Promise<string> {
  const product = `${(await read('/sys/class/dmi/id/sys_vendor')) ?? ''} ${(await read('/sys/class/dmi/id/product_name')) ?? ''}`;
  const vm: [RegExp, string][] = [
    [/QEMU|KVM/i, 'KVM virtual machine'],
    [/VMware/i, 'VMware virtual machine'],
    [/VirtualBox/i, 'VirtualBox virtual machine'],
    [/Microsoft Corporation Virtual/i, 'Hyper-V virtual machine'],
    [/Xen/i, 'Xen virtual machine'],
    [/Amazon EC2/i, 'AWS EC2 instance'],
    [/Google Compute/i, 'Google Cloud instance'],
    [/DigitalOcean/i, 'DigitalOcean droplet'],
  ];
  const match = vm.find(([re]) => re.test(product));
  if (match) return match[1];
  const cgroup = (await read('/proc/1/cgroup')) ?? '';
  if (/lxc/.test(cgroup) || (await read('/proc/1/environ'))?.includes('container=lxc')) return 'LXC container';
  return product.trim() ? `Bare metal (${product.trim()})` : 'Bare metal';
}

async function primaryIpAndDomain(): Promise<{ ip: string | null; domain: string | null }> {
  const route = await import('./network.js');
  const iface = await route.defaultInterface();
  const ip = iface ? await route.ipv4Of(iface.name) : null;
  const resolv = (await read(host('/run/systemd/resolve/resolv.conf'))) ?? (await read(host('/etc/resolv.conf'))) ?? '';
  const domain = /^(?:search|domain)\s+(\S+)/m.exec(resolv)?.[1] ?? null;
  return { ip, domain };
}

/** Activity, Docker and VM routes only need the boot time, not a hardware scan. */
export async function readUptime(): Promise<Pick<HostSystem, 'uptimeSeconds' | 'bootedAt'>> {
  const uptime = await read('/proc/uptime');
  const uptimeSeconds = Math.round(Number(uptime?.split(' ')[0] ?? 0));
  return { uptimeSeconds, bootedAt: new Date(Date.now() - uptimeSeconds * 1000).toISOString() };
}

export async function collectSystem(): Promise<HostSystem> {
  const [os, hostname, kernel, kernelBuild, uptime, platform, net] = await Promise.all([
    detectOs(),
    read(host('/etc/hostname')).then(async (h) => h || (await read('/proc/sys/kernel/hostname')) || 'localhost'),
    read('/proc/sys/kernel/osrelease'),
    read('/proc/sys/kernel/version'),
    readUptime(),
    detectPlatform(),
    primaryIpAndDomain(),
  ]);
  const arch = (await run('uname', ['-m']))?.trim() || (process.arch === 'x64' ? 'x86_64' : process.arch);
  return {
    hostname: hostname.split('.')[0]!,
    ...os,
    platform,
    kernel: kernel ?? 'unknown',
    kernelBuild: kernelBuild ?? '',
    arch,
    ...uptime,
    primaryIp: net.ip,
    domain: net.domain,
  };
}

export const loadAverage = async (): Promise<[number, number, number]> => {
  const t = (await read('/proc/loadavg')) ?? '0 0 0';
  const [a, b, c] = t.split(' ').map(Number);
  return [a ?? 0, b ?? 0, c ?? 0];
};

export { readNum };
