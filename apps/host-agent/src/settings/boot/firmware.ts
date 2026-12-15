// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile } from 'node:fs/promises';
import type { BootPartition } from '@servix/types';
import { read } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';

/** UEFI when the kernel exposes EFI runtime services (/sys/firmware/efi). */
export async function bootMode(): Promise<'uefi' | 'bios'> {
  return (await read('/sys/firmware/efi/fw_platform_size')) != null || (await hostCmd(['test', '-d', '/sys/firmware/efi'])).code === 0 ? 'uefi' : 'bios';
}

/** SecureBoot EFI variable: 4 attribute bytes, then 1 = on. null when it can't be read. */
export async function secureBoot(): Promise<boolean | null> {
  try {
    const buf = await readFile('/sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c');
    return buf.length >= 5 ? buf[4] === 1 : null;
  } catch {
    const r = await hostCmd(['mokutil', '--sb-state']);
    if (r.code !== 0) return null;
    return /SecureBoot enabled/i.test(r.out);
  }
}

/** The partition holding the kernels: /boot/efi (ESP), else /boot, else the filesystem /boot lives on. */
export async function bootPartition(): Promise<BootPartition | null> {
  for (const target of ['/boot/efi', '/efi', '/boot']) {
    const r = await hostCmd(['findmnt', '-n', '-b', '-o', 'SOURCE,TARGET,SIZE,FSTYPE', '--mountpoint', target]);
    const line = r.out.trim().split('\n')[0];
    if (r.code !== 0 || !line) continue;
    const [device, mountPoint, size, fsType] = line.split(/\s+/);
    if (device && mountPoint) return { device, mountPoint, size: Number(size) || 0, fsType: fsType ?? '' };
  }
  const r = await hostCmd(['findmnt', '-n', '-b', '-o', 'SOURCE,TARGET,SIZE,FSTYPE', '-T', '/boot']);
  const [device, mountPoint, size, fsType] = (r.out.trim().split('\n')[0] ?? '').split(/\s+/);
  return device && mountPoint ? { device, mountPoint, size: Number(size) || 0, fsType: fsType ?? '' } : null;
}
