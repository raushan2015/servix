// Author: RAUSHAN KUMAR CHAUDHARY
import type { SystemInfo } from '@servix/types';
import { detectPlatform, parseOsRelease } from '../../collectors/system.js';
import { host, read, run } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostStat } from '../../host-fs.js';
import { bootMode, secureBoot } from '../boot/firmware.js';
import { pendingUpdates } from '../packages/updates.js';
import { isUnraid } from '../unraid.js';
import { currentIdentity, promptShowsHostname } from './identity.js';

const VIRT_NAMES: Record<string, string> = { kvm: 'KVM / QEMU', qemu: 'QEMU', vmware: 'VMware', microsoft: 'Hyper-V', oracle: 'VirtualBox', xen: 'Xen', amazon: 'AWS (Nitro)', google: 'Google Cloud', docker: 'Docker', podman: 'Podman', lxc: 'LXC', 'lxc-libvirt': 'LXC (libvirt)', 'systemd-nspawn': 'systemd-nspawn', wsl: 'WSL', openvz: 'OpenVZ', parallels: 'Parallels', bhyve: 'bhyve', zvm: 'z/VM', firecracker: 'Firecracker' };

async function virtualization(): Promise<{ type: SystemInfo['systemType']; name: string | null }> {
  const c = await hostCmd(['systemd-detect-virt', '--container']);
  if (c.code === 0 && c.out.trim() && c.out.trim() !== 'none') return { type: 'Container', name: VIRT_NAMES[c.out.trim()] ?? c.out.trim() };
  const v = await hostCmd(['systemd-detect-virt', '--vm']);
  if (v.code === 0 && v.out.trim() && v.out.trim() !== 'none') return { type: 'Virtual Machine', name: VIRT_NAMES[v.out.trim()] ?? v.out.trim() };
  if (v.code === 1 && c.code === 1) return { type: 'Physical Machine', name: null };
  // No systemd-detect-virt (Alpine, Unraid): DMI and cgroups.
  const p = await detectPlatform();
  if (/container/i.test(p)) return { type: 'Container', name: p.replace(/ container$/, '') };
  if (/virtual machine|instance|droplet/i.test(p)) return { type: 'Virtual Machine', name: p.replace(/ virtual machine$/, '') };
  return { type: 'Physical Machine', name: null };
}

/** When the OS was installed: the root filesystem's birth time, else the installer log / lost+found (made by mkfs). */
async function installedAt(): Promise<string | null> {
  const b = await hostCmd(['stat', '-c', '%W', '/']);
  const birth = Number(b.out.trim());
  if (b.code === 0 && birth > 0) return new Date(birth * 1000).toISOString();
  for (const p of ['/var/log/installer', '/lost+found', '/etc/machine-id']) {
    const s = await hostStat(p);
    // Images built with reproducible (epoch) timestamps say nothing about the install.
    if (s && s.mtime.getFullYear() >= 2000) return s.mtime.toISOString();
  }
  return null;
}

export async function systemInfo(): Promise<SystemInfo> {
  const os = parseOsRelease(await read(host('/etc/os-release')));
  const unraid = await isUnraid();
  const unraidVersion = unraid ? /version="?([^"\n]+)/.exec((await read(host('/etc/unraid-version'))) ?? '')?.[1] ?? '' : '';
  const [id, uptime, kernel, mode, sb, virt, installed, updates, systemd, prompt] = await Promise.all([
    currentIdentity(),
    read('/proc/uptime'),
    read('/proc/sys/kernel/osrelease'),
    bootMode(),
    secureBoot(),
    virtualization(),
    installedAt(),
    pendingUpdates(),
    hostHasSystemd(),
    promptShowsHostname(),
  ]);
  const uptimeSeconds = Math.round(Number(uptime?.split(' ')[0] ?? 0));
  const machineId = (await read('/sys/class/dmi/id/product_uuid')) || (await read(host('/etc/machine-id'))) || null;
  const version = os.VERSION || os.VERSION_ID || '';
  return {
    ...id,
    distribution: unraid ? 'Unraid' : os.NAME?.replace(/ GNU\/Linux$/, '') || 'Linux',
    osName: unraid ? `Unraid ${unraidVersion}` : os.PRETTY_NAME || os.NAME || 'Linux',
    osVersion: unraid ? unraidVersion : version.includes('(') || !os.VERSION_CODENAME ? version : `${version} (${os.VERSION_CODENAME[0]!.toUpperCase()}${os.VERSION_CODENAME.slice(1)})`,
    osFamily: unraid ? 'unraid' : `${os.ID ?? ''} ${os.ID_LIKE ?? ''}`.trim(),
    kernel: kernel ?? 'unknown',
    arch: (await run('uname', ['-m']))?.trim() || process.arch,
    uptimeSeconds,
    bootedAt: new Date(Date.now() - uptimeSeconds * 1000).toISOString(),
    machineId: machineId?.trim() ?? null,
    bootMode: mode,
    secureBoot: sb,
    installedAt: installed,
    systemType: virt.type,
    virtualization: virt.name,
    updates,
    unraid,
    systemd,
    promptHostname: prompt,
  };
}
