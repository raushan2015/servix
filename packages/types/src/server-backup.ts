// Author: RAUSHAN KUMAR CHAUDHARY
export interface BackupJob {
  id: string;
  name: string;
  type: 'Full' | 'Incremental' | 'Snapshot' | 'DB' | 'VM';
  schedule: string;
  lastRun: string;
  status: 'Success' | 'Failed' | 'Running' | 'Pending';
  active: boolean;
  /** Created here (editable); false for cron lines found on the host. */
  managed?: boolean;
}

/** A backup job Servix runs itself: a tar archive of some folders, on a schedule, keeping the newest few. */
export interface BackupJobDef {
  id: string;
  name: string;
  /** Absolute folders or files on the host. */
  sources: string[];
  /** Folder the archives are written to. */
  destination: string;
  schedule: 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  /** "HH:MM" in the server's time zone (the minute, for hourly). */
  time: string;
  /** 0 = Sunday … 6 = Saturday (weekly). */
  weekday: number;
  /** How many archives to keep. */
  keep: number;
  active: boolean;
  lastRunAt: string | null;
  lastStatus: 'Success' | 'Failed' | 'Running' | 'Pending';
  lastMessage: string;
  lastTaskId: string | null;
}

export interface BackupHistory {
  id: string;
  source?: string;
  type: 'Full' | 'Incremental' | 'Snapshot' | 'DB' | 'VM';
  name: string;
  size: string; // e.g., "320 GB"
  date: string;
  status: 'Success' | 'Failed' | 'Running';
}

/** What restoring one backup will do to the server, asked before it is done. */
export interface RestorePlan {
  /** overwrite: files go back to where they came from. extract: unpacked into a folder of its own. rollback: a ZFS dataset goes back, and what came after it is destroyed. system: the whole system goes back (Timeshift). */
  effect: 'overwrite' | 'extract' | 'rollback' | 'system';
  /** The folder an archive is unpacked into, or the dataset that is rolled back. */
  to: string | null;
  /** overwrite: the folders written over. rollback: the snapshots and clones destroyed. */
  items: string[];
}

export interface RaidDevice {
  device: string;
  model: string;
  size: string;
  status: 'Online' | 'Offline' | 'Rebuilding' | 'Failed';
  temperature: string;
  /** None: the drive is in no array. */
  role: 'Parity 1' | 'Parity 2' | 'Data' | 'Spare' | 'Failed' | 'None';
}

export interface RaidConfig {
  /** None: this server has no software RAID array. */
  status: 'Healthy' | 'Degraded' | 'Failed' | 'Rebuilding' | 'None';
  type: string; // e.g., "RAID 6"
  diskCount: number;
  parityCount: number;
  usableCapacity: string;
  devices: RaidDevice[];
}

export type RaidLevel = 'raid0' | 'raid1' | 'raid5' | 'raid6' | 'raid10';

export interface RaidMember {
  /** '/dev/sdb' or '/dev/sdb1' */
  device: string;
  state: 'active' | 'spare' | 'rebuilding' | 'faulty';
}

/** One mdadm software RAID array, as `mdadm --detail` reports it. */
export interface RaidArray {
  /** 'md0' */
  name: string;
  path: string;
  /** 'raid1', 'raid5'… */
  level: string;
  status: 'Healthy' | 'Degraded' | 'Rebuilding' | 'Failed' | 'Inactive';
  /** mdadm's own words: 'clean, degraded, recovering'. */
  state: string;
  sizeBytes: number;
  /** Drives the array is built for (members that are missing count). */
  raidDevices: number;
  members: RaidMember[];
  /** 'Rebuild 12%', 'Check 40%'; null when idle. */
  progress: string | null;
  mountPoint: string | null;
  fsType: string | null;
  /** Mounted where the running system lives: it cannot be deleted from here. */
  system: boolean;
}

/** A drive or partition that can go into an array: not the system's, not mounted, in no array. */
export interface RaidCandidate {
  path: string;
  sizeBytes: number;
  /** 'Samsung SSD 870 · ext4' — what would be erased. */
  description: string;
}

export interface RaidOverview {
  /** mdadm is on the server. */
  installed: boolean;
  arrays: RaidArray[];
  candidates: RaidCandidate[];
  /** What the server itself reports (mdstat, mdadm, zpool, btrfs). */
  text: string;
}

export interface BackupOverviewData {
  summary: {
    status: 'Healthy' | 'Warning' | 'Critical';
    lastBackup: string;
    totalSize: string;
    snapshotCount: number;
    scheduledJobs: number;
    successfulToday: number;
    recoveryReady: boolean;
  };
  raidStatus: {
    status: 'Healthy' | 'Degraded' | 'Failed' | 'Rebuilding' | 'None';
    type: string;
    diskCount: number;
  };
  storageUsage: {
    totalSize: string;
    categories: {
      name: string;
      size: string;
      percentage: number;
      color: string;
    }[];
  };
  backupChart: {
    date: string;
    full: number; // GB
    incremental: number; // GB
    snapshot: number; // GB
  }[];
  recentBackups: BackupHistory[];
  scheduledJobs: BackupJob[];
  raidConfig: RaidConfig;
  disasterRecovery: {
    offsiteEnabled: boolean;
    replicationEnabled: boolean;
    planConfigured: boolean;
    /** A folder, an rsync target (user@host:/path) or an rclone remote; '' when not set. */
    offsiteTarget: string;
    plan: string;
  };
}
