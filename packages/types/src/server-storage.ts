// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Storage: the host's drives, partitions and filesystems (read from lsblk/smartctl on the host). */

export type DriveKind = 'ssd' | 'hdd' | 'nvme' | 'usb' | 'virtual' | 'other';
export type DriveHealth = 'good' | 'warning' | 'failing' | 'unknown';

export interface StoragePartition {
  /** 'sda1' */
  name: string;
  /** '/dev/sda1' */
  path: string;
  number: number | null;
  /** Byte offset on the disk (for the partition bar). */
  startBytes: number;
  sizeBytes: number;
  fsType: string | null;
  /** Filesystem label. */
  label: string | null;
  uuid: string | null;
  /** Partition type, e.g. 'EFI System', 'Linux filesystem'. */
  typeName: string | null;
  /** Where it (or the LVM/LUKS volume on it) is mounted; 'swap' for active swap. */
  mountPoint: string | null;
  /** 'ubuntu-vg/ubuntu-lv' when the mount belongs to a volume stacked on this partition. */
  via: string | null;
  /** Filesystem that is actually mounted (the LV's ext4 for an LVM partition). */
  mountedFs: string | null;
  usedBytes: number | null;
  freeBytes: number | null;
  /** Holds the running system (/, /boot, swap…): no format, delete or unmount. */
  system: boolean;
}

/** Unallocated space between partitions. */
export interface StorageFreeRegion {
  startBytes: number;
  sizeBytes: number;
}

export interface StorageDrive {
  /** 'sda' */
  name: string;
  path: string;
  model: string | null;
  serial: string | null;
  /** Friendly name set in Servix. */
  alias: string | null;
  kind: DriveKind;
  /** 'SSD', 'HDD', 'NVMe', 'USB SSD'… */
  typeLabel: string;
  /** 'SATA', 'NVMe', 'USB'… */
  interface: string;
  internal: boolean;
  removable: boolean;
  sizeBytes: number;
  /** 'gpt' | 'dos' | null (no partition table). */
  partitionTable: string | null;
  partitions: StoragePartition[];
  free: StorageFreeRegion[];
  /** The whole disk carries a filesystem (no partition table). */
  wholeDiskFs: string | null;
  fileSystems: string[];
  mountPoints: string[];
  status: 'mounted' | 'partial' | 'not_mounted';
  health: DriveHealth;
  temperatureC: number | null;
  system: boolean;
}

export interface StorageSummary {
  totalDrives: number;
  internal: number;
  external: number;
  capacityBytes: number;
  usedBytes: number;
  freeBytes: number;
  /** Drives with at least one mounted filesystem / drives that have filesystems. */
  mounted: number;
  mountable: number;
  healthy: number;
}

export interface StorageOverview {
  summary: StorageSummary;
  drives: StorageDrive[];
  scannedAt: string;
}

export interface SmartAttribute {
  id: number;
  name: string;
  value: number | null;
  worst: number | null;
  threshold: number | null;
  raw: string;
}

export interface SmartReport {
  available: boolean;
  /** Why SMART is unavailable (USB bridge, virtual disk…). */
  reason: string | null;
  passed: boolean | null;
  temperatureC: number | null;
  powerOnHours: number | null;
  powerCycles: number | null;
  reallocatedSectors: number | null;
  pendingSectors: number | null;
  uncorrectableSectors: number | null;
  percentageUsed: number | null;
  firmware: string | null;
  rotationRpm: number | null;
  formFactor: string | null;
  attributes: SmartAttribute[];
}

export interface StorageDriveDetail extends StorageDrive {
  smart: SmartReport;
}

export interface FsInfo {
  device: string;
  fsType: string | null;
  mountPoint: string | null;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  inodes: number | null;
  inodesUsed: number | null;
}

export interface MountEntry {
  name: string;
  type: 'folder' | 'file' | 'link';
  /** Folders: number of entries (capped at 10 000). */
  items: number | null;
  sizeBytes: number | null;
  modifiedAt: string | null;
}

export interface MountContents {
  mountPoint: string;
  path: string;
  entries: MountEntry[];
}

export interface BenchmarkResult {
  device: string;
  readMBps: number | null;
  writeMBps: number | null;
  /** Where the write test ran (a temporary file on the mounted filesystem). */
  writeTarget: string | null;
  output: string;
}

export type StorageFsType = 'ext4' | 'xfs' | 'btrfs' | 'exfat' | 'vfat' | 'ntfs';

// ── Swap ──

export interface SwapArea {
  /** '/swap.img' or '/dev/sdb2' */
  path: string;
  kind: 'file' | 'partition' | 'zram';
  sizeBytes: number;
  usedBytes: number;
  priority: number;
  /** Switched on again at every start of the server (it is in /etc/fstab). */
  persistent: boolean;
}

export interface SwapOverview {
  areas: SwapArea[];
  totalBytes: number;
  usedBytes: number;
  memoryBytes: number;
  /** Memory that can be handed out without swapping (MemAvailable). */
  memoryAvailableBytes: number;
  /** 0–200: how readily the kernel moves memory to swap (60 is the usual default). */
  swappiness: number;
  /** A path for a new swap file that is not taken. */
  suggestedPath: string;
  /** Free space where that file would be made. */
  freeBytes: number;
}

// ── Network drives ──

export type NetworkDriveType = 'nfs' | 'smb';

export interface NetworkDrive {
  type: NetworkDriveType;
  /** 'nas.lan:/volume1/media' or '//nas.lan/media' */
  source: string;
  mountPoint: string;
  mounted: boolean;
  /** Mounted again at every start of the server (it is in /etc/fstab). */
  persistent: boolean;
  /** Set up from this page (its fstab line and password file may be removed here). */
  ours: boolean;
  readOnly: boolean;
  /** SMB: the account it signs in with; null for a guest sign-in or NFS. */
  username: string | null;
  sizeBytes: number | null;
  usedBytes: number | null;
  /** Mounted, but the other machine does not answer (it is off or out of reach). */
  stalled: boolean;
}

export interface NetworkDrivesOverview {
  /** The helper programs that mount each kind are on the server. */
  tools: Record<NetworkDriveType, boolean>;
  drives: NetworkDrive[];
}

// ── NFS exports (this server's own folders, shared over NFS) ──

export interface NfsExportClient {
  /** Who may mount it: '*', '192.168.1.0/24', '192.168.1.20', 'nas.lan' or '*.lan'. */
  host: string;
  readOnly: boolean;
}

/** Which user the files are written as: 'root' maps a client's root to nobody (the usual), 'all' maps everyone, 'none' trusts the client's root. */
export type NfsSquash = 'root' | 'all' | 'none';

export interface NfsExport {
  path: string;
  clients: NfsExportClient[];
  squash: NfsSquash;
  /** Set up from this page (kept in /etc/exports.d/servix.exports); others are shown, not changed. */
  ours: boolean;
  /** The NFS server offers it right now. */
  active: boolean;
  /** The folder is there. */
  exists: boolean;
}

export interface NfsExportsOverview {
  /** The NFS server program is on this machine. */
  installed: boolean;
  running: boolean;
  exports: NfsExport[];
  /** This server's addresses, for the mount command shown to the user. */
  addresses: string[];
  /** Addresses of the machines that have a share mounted now (NFSv4). */
  connected: string[];
}

// ── Encrypted drives (LUKS) ──

export interface EncryptedDrive {
  /** '/dev/sdb1' */
  device: string;
  uuid: string;
  sizeBytes: number;
  /** 'Partition of Samsung SSD 870' */
  description: string;
  /** 'LUKS2' */
  version: string | null;
  /** Passphrases and key files that open it. */
  keySlots: number;
  unlocked: boolean;
  /** '/dev/mapper/luks-…' while unlocked. */
  mapper: string | null;
  /** The file system inside, known while unlocked. */
  fsType: string | null;
  mountPoint: string | null;
  usedBytes: number | null;
  freeBytes: number | null;
  /** Where it is mounted when unlocked from this page. */
  savedMountPoint: string | null;
  /** Unlocked at every start of the server with a key file kept on the system drive. */
  autoUnlock: boolean;
  /** Holds the running system: shown, never changed here. */
  system: boolean;
}

export interface EncryptionOverview {
  /** cryptsetup is on the server. */
  installed: boolean;
  drives: EncryptedDrive[];
  /** Free drives and partitions that can be encrypted (they are erased). */
  candidates: { path: string; sizeBytes: number; description: string }[];
  /** The server can unlock drives by itself at start-up (/etc/crypttab is honoured). */
  autoUnlockSupported: boolean;
}
