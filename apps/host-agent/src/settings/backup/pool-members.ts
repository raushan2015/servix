// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { parseBtrfsShow } from './btrfs/parse.js';
import { parseZpoolStatus } from './zfs/parse.js';

/** What holds a drive that is encrypted and unlocked (the kernel keeps it open). */
export const UNLOCKED = 'an unlocked encrypted drive';

/**
 * Devices held by a ZFS pool in use, a mounted Btrfs volume or an LVM volume
 * group, with who holds them. lsblk shows a mount point on one drive of a Btrfs volume only,
 * and none on a ZFS member — without this list they would look free.
 */
export async function poolMembers(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const [zpool, show, mounted, pvs, crypt] = await Promise.all([
    hostCmd(['zpool', 'status', '-P'], 15_000),
    hostCmd(['btrfs', 'filesystem', 'show', '--raw'], 15_000),
    hostCmd(['findmnt', '-rn', '-t', 'btrfs', '-o', 'UUID'], 10_000),
    hostCmd(['pvs', '--noheadings', '--separator', '\t', '-o', 'pv_name,vg_name'], 15_000),
    hostCmd(['lsblk', '-rn', '-o', 'PATH,TYPE,PKNAME'], 15_000),
  ]);
  if (zpool.code === 0) for (const p of parseZpoolStatus(zpool.out)) for (const d of p.devices) if (d.name.startsWith('/dev/')) out.set(d.name, `the ZFS pool ${p.name}`);
  if (show.code === 0) {
    const live = new Set(mounted.out.split('\n').map((l) => l.trim()).filter(Boolean));
    for (const v of parseBtrfsShow(show.out)) {
      if (!live.has(v.uuid)) continue;
      for (const d of v.devices) if (d.path) out.set(d.path, `the Btrfs volume ${v.label ?? v.uuid.slice(0, 8)}`);
    }
  }
  // A drive of a volume group shows no mount point either; its volumes may all be unmounted.
  if (pvs.code === 0)
    for (const line of pvs.out.split('\n')) {
      const [dev, vg] = line.trim().split('\t');
      if (dev?.startsWith('/dev/') && vg) out.set(dev, `the LVM volume group ${vg}`);
    }
  // An unlocked encrypted drive that is not mounted looks idle too, and the kernel holds it open.
  for (const line of crypt.out.split('\n')) {
    const [, type, parent] = line.trim().split(' ');
    if (type === 'crypt' && parent && !out.has(`/dev/${parent}`)) out.set(`/dev/${parent}`, UNLOCKED);
  }
  return out;
}

/** '/dev/sdb1' is on '/dev/sdb', '/dev/loop2p1' on '/dev/loop2' — and '/dev/loop20' is not. Pure (tested). */
export function isPartitionOf(part: string, disk: string): boolean {
  return part.startsWith(disk) && (/\d$/.test(disk) ? /^p\d+$/ : /^\d+$/).test(part.slice(disk.length));
}

/** Who holds this drive or one of its partitions ('/dev/sdb' matches a pool on '/dev/sdb1'), or null. */
export function heldBy(members: Map<string, string>, path: string): string | null {
  for (const [dev, owner] of members) if (dev === path || isPartitionOf(dev, path)) return owner;
  return null;
}
