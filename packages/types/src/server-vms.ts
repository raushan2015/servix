// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Virtual Machines (docs/design/mockups/My-server-virtual-machine.png). Bytes unless noted. */
export type VmState = 'running' | 'paused' | 'shutoff' | 'crashed' | 'suspended' | 'other';

export interface VmSummary {
  libvirt: { available: boolean; version: string | null; reason: string | null };
  kvm: boolean;
  total: number;
  running: number;
  stopped: number;
  paused: number;
  host: {
    cpuPct: number;
    cores: number;
    threads: number;
    memUsed: number;
    memTotal: number;
    storageUsed: number;
    storageTotal: number;
  };
}

/** Systems a VM can show the mark of (its icon); the first eight are the ones told apart by name alone. */
export const VM_OS_FAMILIES = [
  'ubuntu', 'debian', 'windows', 'kali', 'centos', 'fedora', 'linux', 'other',
  'almalinux', 'alpine', 'arch', 'cachyos', 'chromeos', 'coreos', 'deepin', 'devuan', 'elementary', 'endeavouros',
  'freebsd', 'garuda', 'gentoo', 'manjaro', 'mint', 'mxlinux', 'netbsd', 'nixos', 'openbsd', 'opensuse', 'oracle',
  'parrot', 'popos', 'redhat', 'rocky', 'scientific', 'slackware', 'steamos', 'tails', 'void', 'vyos', 'zorin',
] as const;
export type VmOsFamily = (typeof VM_OS_FAMILIES)[number];

export interface VmItem {
  name: string;
  uuid: string;
  description: string | null;
  os: string | null;
  /** The icon: chosen when the VM was made, else read from the system installed. */
  osFamily: VmOsFamily;
  /** Address of the web page the VM serves ("[IP]" stands for the VM's address); null = none given. */
  webUi: string | null;
  /** The user names of the system Servix installed in it by itself; null = it was not installed that way. */
  login: string[] | null;
  state: VmState;
  vcpus: number;
  cpuPct: number | null;
  memUsed: number | null;
  memMax: number;
  diskUsed: number | null;
  diskCapacity: number | null;
  ip: string | null;
  startedAt: string | null;
  autostart: boolean;
}

export interface VmDetail extends VmItem {
  id: number | null;
  /** Host name of the node running libvirt. */
  node: string;
  createdAt: string | null;
  mac: string | null;
  bridge: string | null;
  datastore: string | null;
  /** `pending`: the change waits for the next full shutdown and start ('add' = not in the running machine yet, 'remove' = still in it). */
  disks: { target: string; source: string; bus: string; capacity: number | null; allocation: number | null; pending: 'add' | 'remove' | null }[];
  /** The CD drive and the ISO in it (source null = empty drive); null when the VM has no CD drive. */
  cdrom: { target: string; source: string | null } | null;
  /** Network cards. `pending`: waits for the next full shutdown and start ('change' = another network or card type is saved). */
  nics: { mac: string; kind: 'network' | 'bridge'; source: string; model: string; linkUp: boolean; pending: 'add' | 'remove' | 'change' | null }[];
  /** What the VM starts from, in order (as saved: a change applies at the next start). */
  boot: { order: VmBootDevice[]; menu: boolean };
  vnc: { port: number; listen: string } | null;
  rxRate: number;
  txRate: number;
  history: { t: string; cpu: number; mem: number; disk: number }[];
}

export type VmBootDevice = 'hd' | 'cdrom' | 'network';

/** Where a VM's network card can be plugged in. */
export interface VmNicSource {
  kind: 'network' | 'bridge';
  name: string;
  note: string | null;
}

export interface VmSnapshot {
  name: string;
  createdAt: string | null;
  state: string;
  current: boolean;
  description: string | null;
}

export interface VmNetwork {
  name: string;
  active: boolean;
  autostart: boolean;
  bridge: string | null;
  forward: string | null;
  subnet: string | null;
}

export interface StoragePool {
  name: string;
  state: string;
  type: string | null;
  path: string | null;
  capacity: number;
  allocation: number;
  available: number;
}

export interface VmIso {
  name: string;
  pool: string;
  path: string;
  size: number;
}

/** What a person signs in to a VM with, as it was set when Servix installed its system. */
export interface VmLogin {
  users: string[];
  password: string;
}

export interface VmTemplate {
  key: string;
  name: string;
  description: string;
  osFamily: VmOsFamily;
  group: 'windows' | 'linux' | 'other';
  /** Finds this system's install ISO among file names (a regular expression, letter case ignored). */
  isoMatch: string;
  /** Official download (null = bring your own ISO, e.g. Windows). */
  isoUrl: string | null;
  /** Servix can install it by itself: the VM comes up installed, with the password given when it was created. */
  unattended: boolean;
  vcpus: number;
  memoryMb: number;
  diskGb: number;
}

export interface VmActivity {
  id: string;
  title: string;
  detail: string | null;
  at: string;
  kind: 'start' | 'stop' | 'snapshot' | 'network' | 'restart' | 'create' | 'other';
}

/** A device of the server that can be handed to a VM whole (PCI passthrough). */
export interface VmHostPci {
  /** PCI address, e.g. 0000:01:00.0. */
  address: string;
  name: string;
  /** The other functions of the same card (a graphics card's own sound output), by address. */
  functions: string[];
  /** What sort of device it is (from its PCI class). */
  kind: 'gpu' | 'audio' | 'usb' | 'network' | 'storage' | 'other';
  /** Its IOMMU group: every device of one group goes to the VM together. null = IOMMU is off. */
  group: number | null;
  /** The server itself runs on it (its network card that is up, the controller of a drive with something mounted): never handed over. */
  inUse: boolean;
}

/** What this server offers a new VM (Create VM › more options). */
export interface VmCreateOptions {
  /** Processor threads of the server, one list per core (two entries = hyper-threading). */
  cores: number[][];
  /** UEFI firmware (OVMF) is installed. */
  uefi: boolean;
  /** A software TPM (swtpm) is installed. */
  tpm: boolean;
  /** virtiofsd is installed (folder sharing in virtiofs mode). */
  virtiofs: boolean;
  /** QEMU on this server can serve a VM's screen over SPICE. */
  spice: boolean;
  /** The server can hand PCI devices to a VM (IOMMU is on). */
  passthrough: boolean;
  gpus: VmHostPci[];
  audio: VmHostPci[];
  /** Every other PCI device that can be handed over (network cards, NVMe and USB controllers…). */
  pci: VmHostPci[];
  /** USB devices plugged into the server; id is vendor:product, and vendor:product@port (@1-3) for one of two of the same model. */
  usb: { id: string; name: string }[];
  /** Whole drives of the server a VM can be given as its disk (by their /dev/disk/by-id path, or by-path for one without). */
  drives: { path: string; name: string; size: number; /** It holds the server's own system or something mounted. */ inUse: boolean }[];
  /** Keyboards and mice of the server a VM can take over (evdev, /dev/input/by-id). */
  inputs: { path: string; name: string; kind: 'keyboard' | 'mouse' }[];
}

export type VmDiskBus = 'virtio' | 'sata' | 'scsi' | 'ide' | 'usb';
export type VmDiskCache = 'default' | 'none' | 'writeback' | 'writethrough' | 'directsync' | 'unsafe';

/**
 * Edit VM: the VM's saved definition in the shape of the Create VM form. What the VM has
 * and the form has no field for (a watchdog, a serial port…) is kept as it is on saving.
 */
export interface VmConfig {
  name: string;
  /** The machine runs: what is saved takes effect at its next full shutdown and start. */
  running: boolean;
  description: string;
  vcpus: number;
  memoryMb: number;
  maxMemoryMb: number;
  cpuMode: 'host-passthrough' | 'emulated';
  migratable: boolean | null;
  pinnedCpus: number[];
  topology: { sockets: number; cores: number; threads: number } | null;
  machine: 'q35' | 'i440fx';
  firmware: 'bios' | 'uefi' | 'uefi-tpm';
  usbController: 'ehci' | 'xhci-nec' | 'xhci-qemu' | null;
  bootOrder: { hd?: number; cdrom?: number; network?: number };
  hyperv: boolean;
  clock: 'utc' | 'localtime';
  balloon: boolean;
  icon: string | null;
  webUi: string | null;
  consoleProtocol: 'vnc' | 'spice';
  copyPaste: boolean;
  video: 'qxl' | 'virtio' | 'vga' | 'cirrus' | 'vmvga';
  displays: number | null;
  videoMemoryMb: number | null;
  vncPort: number | null;
  vncPassword: string | null;
  keymap: string | null;
  gpus: { address: string; rom: string | null; multifunction: boolean }[];
  sounds: string[];
  soundModel: 'ich9' | 'ich6' | 'ac97' | null;
  pciDevices: string[];
  /** The first is the disk the VM starts from. */
  disks: {
    target: string;
    path: string;
    kind: 'file' | 'device';
    bus: VmDiskBus;
    cache: VmDiskCache;
    capacity: number | null;
  }[];
  /** ISOs in the CD drives (null = an empty drive): the first is the one started from, the second the drivers disc. */
  cdroms: (string | null)[];
  nics: { kind: 'network' | 'bridge'; source: string; model: string; mac: string }[];
  shares: { mode: '9p' | 'virtiofs'; path: string; tag: string }[];
  usbDevices: { id: string; optional: boolean; bootOrder: number | null }[];
  inputs: string[];
  autostart: boolean;
}

/** Long-running agent job (ISO download, VM create, VM clone). */
export interface VmTask {
  id: string;
  kind: 'iso-download' | 'vm-create' | 'vm-clone';
  title: string;
  state: 'running' | 'done' | 'failed';
  /** 0–100, null when unknown. */
  progress: number | null;
  message: string | null;
  startedAt: string;
}
