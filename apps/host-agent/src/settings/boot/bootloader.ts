// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootloaderConfig } from '@servix/types';
import { hostStat, hostWhich } from '../../host-fs.js';
import { AgentError } from '../../http.js';
import type { BootloaderDriver } from './driver.js';
import { grub } from './grub.js';
import { loaderRoot, systemdBoot } from './systemd-boot.js';
import { syslinux, syslinuxPath } from './syslinux.js';

/**
 * Which bootloader this host uses, by its files: GRUB (/etc/default/grub or
 * grub.cfg), systemd-boot (loader.conf), syslinux/extlinux (Unraid).
 */
export async function detectBootloader(): Promise<BootloaderDriver | null> {
  if ((await hostStat('/etc/default/grub')) || (await hostStat('/boot/grub/grub.cfg')) || (await hostStat('/boot/grub2/grub.cfg'))) return grub;
  if (await loaderRoot()) return systemdBoot;
  if (await syslinuxPath()) return syslinux;
  if (await hostWhich('grub-install', 'grub2-install')) return grub;
  return null;
}

export async function requireBootloader(): Promise<BootloaderDriver> {
  const d = await detectBootloader();
  if (!d) throw new AgentError(422, 'BOOTLOADER_UNKNOWN', 'No supported bootloader (GRUB, systemd-boot or syslinux) was found on this server');
  return d;
}

export async function bootloaderConfig(): Promise<BootloaderConfig> {
  const d = await detectBootloader();
  if (!d) {
    return { bootloader: 'unknown', configPath: null, content: '', editable: false, entries: [], defaultId: null, timeout: null, cmdline: '', updateCommand: null, perKernelParams: false, recoveryEntryId: null, hasBackup: false };
  }
  return d.config();
}
