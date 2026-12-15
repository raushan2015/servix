// Author: RAUSHAN KUMAR CHAUDHARY
import { btrfsInstalled, listVolumes } from './btrfs/overview.js';
import { raidArrays } from './real.js';
import { listPools, zfsInstalled } from './zfs/overview.js';

type Summary = Awaited<ReturnType<typeof raidArrays>>;

/** The drive a device is on: sdb1 → sdb, nvme0n1p2 → nvme0n1, loop3 → loop3. Pure (tested). */
export function diskOf(device: string): string {
  const name = device.replace(/^\/dev\//, '');
  return /^(nvme\d+n\d+|mmcblk\d+|loop\d+)p\d+$/.exec(name)?.[1] ?? (/^(nvme\d+n\d+|mmcblk\d+|loop\d+)$/.test(name) ? name : name.replace(/\d+$/, ''));
}

/**
 * Everything on this server that keeps data on more than one drive, for the
 * Backup page's RAID card: mdadm arrays, ZFS pools and Btrfs volumes with
 * several drives. Without the last two a server on a ZFS mirror would be
 * told that none of its drives is mirrored.
 */
export async function redundancy(): Promise<Summary> {
  const [md, pools, volumes] = await Promise.all([
    raidArrays(),
    zfsInstalled().then((yes) => (yes ? listPools() : [])).catch(() => []),
    btrfsInstalled().then((yes) => (yes ? listVolumes() : [])).catch(() => []),
  ]);
  const multi = volumes.filter((v) => v.devices.length > 1 || v.missing > 0);
  if (!pools.length && !multi.length) return md;

  const members = new Map(md.members);
  const kinds = md.arrays.length ? [md.type.replace(/^raid/, 'RAID ')] : [];
  let degraded = md.status === 'Degraded';
  let parity = md.parityCount;
  let usable = md.usableBytes;
  for (const p of pools) {
    kinds.push(`ZFS ${p.layout}`);
    if (p.status !== 'Healthy') degraded = true;
    parity = Math.max(parity, Number(/RAID-Z(\d)/.exec(p.layout)?.[1] ?? 0));
    const root = p.datasets.find((d) => d.name === p.name);
    usable += root ? root.usedBytes + root.availBytes : p.sizeBytes;
    for (const d of p.devices) if (d.name.startsWith('/dev/')) members.set(diskOf(d.name), d.role === 'spare' ? 'Spare' : d.state === 'ONLINE' ? 'Data' : 'Failed');
  }
  for (const v of multi) {
    const profile = v.dataProfile?.split('+')[0] ?? null;
    kinds.push(`Btrfs ${profile ? profile.replace(/^raid/, 'RAID ').replace(/^single$/, 'single') : 'volume'}`);
    if (v.missing || v.devices.some((d) => d.errors)) degraded = true;
    parity = Math.max(parity, profile === 'raid6' ? 2 : profile === 'raid5' ? 1 : 0);
    const copies = profile === 'raid1' || profile === 'raid10' ? 2 : profile === 'raid1c3' ? 3 : 1;
    usable += Math.floor(v.sizeBytes / copies);
    for (const d of v.devices) if (d.path) members.set(diskOf(d.path), d.errors ? 'Failed' : 'Data');
  }
  const unique = [...new Set(kinds)];
  return {
    status: degraded ? 'Degraded' : 'Healthy',
    type: unique.length === 1 ? unique[0]! : unique.join(' + '),
    diskCount: members.size,
    parityCount: parity,
    usableBytes: usable,
    arrays: [...md.arrays, ...pools.map((p) => p.name), ...multi.map((v) => v.label ?? v.uuid.slice(0, 8))],
    members,
  };
}
