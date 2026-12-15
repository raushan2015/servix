// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Boot & Kernel: kernels, bootloader (GRUB, systemd-boot, syslinux), UEFI boot order. */

export type Bootloader = 'grub' | 'systemd-boot' | 'syslinux' | 'unknown';

export interface BootKernel {
  /** "6.8.0-31-generic" */
  version: string;
  /** LTS when the kernel series is a kernel.org longterm branch. */
  type: 'LTS' | 'Stable';
  installedAt: string | null;
  running: boolean;
  isDefault: boolean;
  /** Package that ships the kernel; null = not removable from here. */
  package: string | null;
  /** Bootloader entry that boots it (for Set Default). */
  entryId: string | null;
}

export interface BootPartition {
  device: string;
  mountPoint: string;
  size: number;
  fsType: string;
}

export interface BootSummary {
  kernel: string;
  osName: string;
  bootMode: 'uefi' | 'bios';
  /** null = unknown (no efivars). */
  secureBoot: boolean | null;
  bootloader: Bootloader;
  defaultEntry: { title: string; kernel: string | null } | null;
  bootPartition: BootPartition | null;
  uptimeSeconds: number;
  bootedAt: string;
  kernels: BootKernel[];
  /** apt, dnf… when kernels can be installed/removed from here. */
  packageManager: string | null;
  /** update-initramfs, dracut, mkinitcpio, mkinitfs — null when none is installed. */
  initramfsTool: string | null;
}

export interface KernelHardware {
  cpu: string;
  vendor: string;
  /** "VT-x", "AMD-V" or null. */
  virtualization: string | null;
  iommu: boolean;
  iommuGroups: number;
  microcode: string | null;
  kvm: boolean;
  checks: { label: string; ok: boolean; value: string }[];
}

export interface KernelInfo {
  version: string;
  osName: string;
  arch: string;
  buildDate: string | null;
  compiler: string | null;
  /** /proc/cmdline without BOOT_IMAGE, root= and ro. */
  bootParams: string;
  cmdline: string;
  modulesLoaded: number;
  features: string[];
  hardware: KernelHardware;
}

export interface BootEntry {
  id: string;
  title: string;
  kernel: string | null;
  /** Kernel parameters of this entry, when the bootloader keeps them per entry. */
  options: string | null;
}

export interface BootloaderConfig {
  bootloader: Bootloader;
  configPath: string | null;
  content: string;
  /** False when the file is missing or the bootloader is unknown. */
  editable: boolean;
  entries: BootEntry[];
  defaultId: string | null;
  /** Seconds. */
  timeout: number | null;
  /** Kernel parameters the bootloader adds to every entry (GRUB_CMDLINE_LINUX_DEFAULT…). */
  cmdline: string;
  /** "update-grub", "grub2-mkconfig" — regenerate after changes; null = not needed. */
  updateCommand: string | null;
  /** grubby / systemd-boot: parameters can differ per kernel. */
  perKernelParams: boolean;
  recoveryEntryId: string | null;
  /** A pre-Servix copy exists (Reset to Default). */
  hasBackup: boolean;
}

export interface BootOrderEntry {
  /** "0003" */
  num: string;
  label: string;
  active: boolean;
  /** UEFI, Network, USB… */
  type: string;
}

export interface BootOrder {
  supported: boolean;
  reason: string | null;
  order: string[];
  entries: BootOrderEntry[];
  current: string | null;
  next: string | null;
}

export interface KernelModule {
  name: string;
  size: number;
  usedBy: string[];
  instances: number;
}

export interface AvailableKernel {
  package: string;
  version: string;
  installed: boolean;
}
