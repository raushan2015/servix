// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * My Server (docs: My-server-Dashboard.png). Produced by apps/host-agent,
 * relayed by the API. All sizes in bytes, rates in bytes/second.
 */
export type HealthState = 'ok' | 'warning' | 'critical' | 'unknown' | 'not_configured';

export interface HostSystem {
  hostname: string;
  /** e.g. "Ubuntu 26.04.1 LTS" or "Unraid 6.12.9" */
  osName: string;
  osVersion: string;
  /** Detected from /etc/os-release and vendor files; picks the logo on the page. */
  osFamily: 'unraid' | 'proxmox' | 'truenas' | 'ubuntu' | 'debian' | 'fedora' | 'rhel' | 'alpine' | 'arch' | 'linux';
  /** Bare metal, or the hypervisor/container the host itself runs in (DMI / cgroup). */
  platform: string;
  kernel: string;
  kernelBuild: string;
  arch: string;
  uptimeSeconds: number;
  bootedAt: string;
  primaryIp: string | null;
  domain: string | null;
}

export interface HostCpu {
  model: string;
  cores: number;
  threads: number;
  usagePct: number;
  frequencyMhz: number | null;
  maxFrequencyMhz: number | null;
  temperatureC: number | null;
  load: [number, number, number];
}

export interface HostMemory {
  total: number;
  used: number;
  available: number;
  usedPct: number;
  type: string | null;
  /** Installed RAM from SMBIOS (total above is what the OS can use). */
  installed: number | null;
  swapTotal: number;
  swapUsed: number;
  /** PSI "some avg10" — share of time tasks waited on memory. */
  pressurePct: number | null;
  pressure: 'low' | 'moderate' | 'high' | 'unknown';
}

export interface HostBoard {
  manufacturer: string | null;
  model: string | null;
  product: string | null;
  biosVersion: string | null;
  biosDate: string | null;
  chipset: string | null;
  /** Masked except the first and last group. */
  uuid: string | null;
}

export interface HostHealthItem {
  key: 'cpu_temp' | 'board_temp' | 'drives' | 'fans' | 'network' | 'docker' | 'virtualization' | 'backup';
  label: string;
  state: HealthState;
  value: string;
}

export interface HostNetwork {
  iface: string | null;
  state: 'up' | 'down' | 'unknown';
  speedMbps: number | null;
  duplex: string | null;
  ipv4: string | null;
  gateway: string | null;
  dns: string[];
  rxRate: number;
  txRate: number;
  packetsIn: number;
  packetsOut: number;
  errorsIn: number;
  errorsOut: number;
}

export interface HostDisk {
  name: string;
  kind: 'hdd' | 'ssd' | 'nvme' | 'usb' | 'other';
  model: string | null;
  size: number;
  interface: string;
  health: HealthState;
  healthText: string;
  temperatureC: number | null;
  /** Largest mounted filesystem on the disk. */
  filesystem: string | null;
  mountPoint: string | null;
  used: number | null;
  capacity: number | null;
  mountedPartitions: number;
  partitions: number;
}

export interface HostGpu {
  index: number;
  vendor: string;
  model: string;
  utilizationPct: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number | null;
  temperatureC: number | null;
}

export interface HostOverview {
  collectedAt: string;
  agentVersion: string;
  system: HostSystem;
  cpu: HostCpu;
  memory: HostMemory;
  board: HostBoard;
  gpus?: HostGpu[];
  health: HostHealthItem[];
  network: HostNetwork;
  disks: HostDisk[];
}

export type HistoryWindow = '1h' | '6h' | '1d' | '7d';

/** Evenly spaced samples, oldest first. Rates in bytes/second. */
export interface HostHistory {
  window: HistoryWindow;
  stepSeconds: number;
  /** swap = % of swap used, load = 1-minute load average, disk = root filesystem used % (recent points). */
  points: { t: string; cpu: number; mem: number; rx: number; tx: number; diskRead: number; diskWrite: number; swap: number; load: number; disk?: number }[];
}

export interface HostActivityItem {
  id: string;
  kind: 'boot' | 'docker' | 'storage' | 'login' | 'login_failed' | 'update' | 'network';
  title: string;
  detail: string | null;
  at: string;
}

/** API response for the page header's server picker. */
export interface ServerSummary {
  id: string;
  name: string;
  address: string;
  online: boolean;
}
