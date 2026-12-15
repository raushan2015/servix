// Author: RAUSHAN KUMAR CHAUDHARY
import type { RaidCandidate } from './server-backup.js';

// ── ZFS ──

export type ZfsLayout = 'stripe' | 'mirror' | 'raidz1' | 'raidz2' | 'raidz3';

export interface ZfsDevice {
  /** The device as zpool names it: '/dev/sdb1' or a GUID when the drive is gone. */
  name: string;
  /** 'ONLINE', 'DEGRADED', 'FAULTED', 'OFFLINE', 'UNAVAIL', 'REMOVED', 'AVAIL' (a spare), 'INUSE'. */
  state: string;
  /** The group it sits in: 'mirror-0', 'raidz1-0', or 'stripe' when it stands alone. */
  group: string;
  role: 'data' | 'spare' | 'log' | 'cache';
  /** Read + write + checksum errors. */
  errors: number;
  /** zpool's own remark: 'was /dev/sdb1', 'resilvering'. */
  note: string | null;
}

export interface ZfsDataset {
  /** 'tank/photos'; the pool's own root dataset is 'tank'. */
  name: string;
  usedBytes: number;
  availBytes: number;
  mountPoint: string | null;
  mounted: boolean;
  compression: string;
  /** null: no limit. */
  quotaBytes: number | null;
}

export interface ZfsSnapshot {
  /** 'tank/photos@before-upgrade' */
  name: string;
  dataset: string;
  usedBytes: number;
  createdAt: string;
}

export interface ZfsPool {
  name: string;
  status: 'Healthy' | 'Degraded' | 'Faulted' | 'Offline' | 'Unavailable';
  /** zpool's own word: ONLINE, DEGRADED… */
  health: string;
  sizeBytes: number;
  usedBytes: number;
  freeBytes: number;
  /** 'Mirror', 'RAID-Z1', 'Stripe', or 'Mixed'. */
  layout: string;
  devices: ZfsDevice[];
  /** The scrub or resilver line: 'scrub repaired 0B in 00:00:01 with 0 errors on …'; null when none ran. */
  scan: string | null;
  /** A scrub or a resilver is running now. */
  busy: 'scrub' | 'resilver' | null;
  /** zpool's "status:" text when something needs attention. */
  problem: string | null;
  datasets: ZfsDataset[];
  snapshots: ZfsSnapshot[];
  /** Holds the running system: it cannot be destroyed or exported from here. */
  system: boolean;
}

/** A pool that is on the drives but not in use (exported, or moved from another server). */
export interface ZfsImportable {
  name: string;
  id: string;
  state: string;
}

export interface ZfsOverview {
  /** The zpool and zfs tools are on the server and the kernel module answers. */
  installed: boolean;
  pools: ZfsPool[];
  importable: ZfsImportable[];
  candidates: RaidCandidate[];
}

// ── Btrfs ──

export type BtrfsProfile = 'single' | 'raid0' | 'raid1' | 'raid1c3' | 'raid10' | 'raid5' | 'raid6';

export interface BtrfsDevice {
  /** '/dev/sdb'; null when the drive is missing. */
  path: string | null;
  devid: number;
  sizeBytes: number;
  usedBytes: number;
  /** Write + read + flush + corruption + generation errors the volume counted on it. */
  errors: number;
}

export interface BtrfsSubvolume {
  id: number;
  /** Path inside the volume: 'photos', 'snapshots/photos-2026-10-05'. */
  path: string;
  /** Made as a snapshot of another subvolume. */
  snapshot: boolean;
  readOnly: boolean;
}

export interface BtrfsVolume {
  uuid: string;
  label: string | null;
  devices: BtrfsDevice[];
  /** Devices the volume was built with that are not there now. */
  missing: number;
  sizeBytes: number;
  usedBytes: number;
  mountPoint: string | null;
  /** 'raid1', 'single'…; null while not mounted (the volume has to be mounted to say). */
  dataProfile: string | null;
  metadataProfile: string | null;
  subvolumes: BtrfsSubvolume[];
  /** 'finished, 0 errors, 2026-10-05 14:02' or 'running, 40%'; null when never scrubbed or not mounted. */
  scrub: string | null;
  busy: 'scrub' | 'balance' | null;
  system: boolean;
}

export interface BtrfsOverview {
  installed: boolean;
  volumes: BtrfsVolume[];
  candidates: RaidCandidate[];
}

// ── LVM ──

export interface LvmVolume {
  /** 'data' */
  name: string;
  /** '/dev/vg0/data' */
  path: string;
  sizeBytes: number;
  fsType: string | null;
  mountPoint: string | null;
  /** What the file system holds, when mounted. */
  usedBytes: number | null;
  /** The volume this is a snapshot of, else null. */
  snapshotOf: string | null;
  /** How full a snapshot's own space is (it becomes useless at 100). */
  snapshotUsedPercent: number | null;
  /** Mounted where the running system lives, or its swap: it cannot be deleted or unmounted from here. */
  system: boolean;
}

export interface LvmGroup {
  name: string;
  sizeBytes: number;
  freeBytes: number;
  /** The drives or partitions the group is made of. */
  devices: { path: string; sizeBytes: number; freeBytes: number }[];
  volumes: LvmVolume[];
  system: boolean;
}

export interface LvmOverview {
  installed: boolean;
  groups: LvmGroup[];
  candidates: RaidCandidate[];
}

// ── Scheduled snapshots (ZFS datasets, Btrfs subvolumes, LVM volumes) ──

export type SnapshotTargetKind = 'zfs' | 'btrfs' | 'lvm';

export interface SnapshotTarget {
  kind: SnapshotTargetKind;
  /** zfs: 'tank/photos' · btrfs: '<volume uuid>:<subvolume path, empty for the top level>' · lvm: 'vg0/data'. */
  target: string;
  /** 'tank/photos', 'data › photos', 'vg0/data' */
  label: string;
}

export interface SnapshotSchedule extends SnapshotTarget {
  id: string;
  schedule: 'hourly' | 'daily' | 'weekly' | 'monthly';
  /** 'HH:MM' in the server's time zone (hourly uses the minutes). */
  time: string;
  /** 0 = Sunday; weekly only. */
  weekday: number;
  /** Snapshots of this schedule that are kept; older ones are deleted. */
  keep: number;
  /** ZFS: also snapshot the datasets below it. */
  recursive: boolean;
  active: boolean;
  lastRunAt: string | null;
  lastStatus: 'Pending' | 'Success' | 'Failed';
  lastMessage: string;
  /** Snapshots this schedule has on the server now; null when the target is gone or not reachable. */
  count: number | null;
}

export interface SnapshotSchedulesOverview {
  schedules: SnapshotSchedule[];
  /** What can be snapshotted on this server now. */
  targets: SnapshotTarget[];
}
