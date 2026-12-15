// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageDrive, StoragePartition } from '@servix/types';

/** Decimal units, as drive makers and the mockup use them: 500 GB, 1.23 TB. */
export function bytes(n: number | null | undefined, digits?: number): string {
  if (n == null) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let i = 0;
  let v = n;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  const d = digits ?? (v >= 100 || i === 0 ? 0 : v >= 10 ? 1 : 2);
  return `${+v.toFixed(d)} ${units[i]}`;
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Filesystem colours on the partition bar and legend. */
export const FS_COLOR: Record<string, string> = {
  vfat: '#22c7a1',
  ext4: '#2f7bff',
  ext3: '#2f7bff',
  xfs: '#5b8cff',
  btrfs: '#7c6cff',
  ntfs: '#a855f7',
  exfat: '#f5a524',
  swap: '#e05b6a',
  LVM2_member: '#14b8a6',
  crypto_LUKS: '#eab308',
};
export const fsColor = (fs: string | null) => (fs ? (FS_COLOR[fs] ?? '#64748b') : '#334155');

/** "EFI (FAT32)", "ext4 ( / )", "Linux Swap" — the caption under a bar segment. */
export function fsCaption(p: StoragePartition): string {
  if (p.mountPoint === 'swap' || p.fsType === 'swap') return 'Linux Swap';
  if (p.fsType === 'vfat') return `${p.label || (p.typeName === 'EFI System' ? 'EFI' : 'FAT')} (FAT32)`;
  if (p.fsType === 'LVM2_member') return p.mountPoint ? `LVM ( ${p.mountPoint} )` : 'LVM';
  if (!p.fsType) return p.typeName ?? 'No filesystem';
  return p.mountPoint ? `${p.fsType} ( ${p.mountPoint} )` : p.fsType;
}

export const fsLabel = (fs: string | null) => (fs === 'vfat' ? 'FAT32' : fs === 'LVM2_member' ? 'LVM' : (fs ?? '—'));

export const driveTitle = (d: StorageDrive) => d.alias || d.model || d.name;

/** Partitions that carry a mountable filesystem. */
export const mountable = (p: StoragePartition) => !!p.fsType && !['swap', 'LVM2_member', 'crypto_LUKS', 'linux_raid_member'].includes(p.fsType);
