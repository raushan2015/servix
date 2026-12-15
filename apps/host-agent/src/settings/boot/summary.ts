// Author: RAUSHAN KUMAR CHAUDHARY
import type { AvailableKernel, BootSummary } from '@servix/types';
import { collectSystem } from '../../collectors/system.js';
import { hostCmd } from '../../host-cmd.js';
import { initramfsTool } from './actions.js';
import { bootloaderConfig } from './bootloader.js';
import { bootMode, bootPartition, secureBoot } from './firmware.js';
import { kernelFlavor, listKernels } from './kernels.js';
import { kernelPackages } from './packages.js';

export async function bootSummary(): Promise<BootSummary> {
  const [sys, mode, sb, part, cfg, pkgs, initramfs] = await Promise.all([collectSystem(), bootMode(), secureBoot(), bootPartition(), bootloaderConfig(), kernelPackages(), initramfsTool()]);
  const def = cfg.entries.find((e) => e.id === cfg.defaultId) ?? null;
  return {
    kernel: sys.kernel,
    osName: sys.osName,
    bootMode: mode,
    secureBoot: sb,
    bootloader: cfg.bootloader,
    defaultEntry: def ? { title: def.title.split(' › ').pop() ?? def.title, kernel: def.kernel } : null,
    bootPartition: part,
    uptimeSeconds: sys.uptimeSeconds,
    bootedAt: sys.bootedAt,
    kernels: await listKernels(cfg.entries, cfg.defaultId, pkgs),
    packageManager: pkgs?.key ?? null,
    initramfsTool: initramfs?.name ?? null,
  };
}

/** Kernels the package manager offers, in the running kernel's flavour (generic, amd64…). */
export async function availableKernels(): Promise<AvailableKernel[]> {
  const pm = await kernelPackages();
  if (!pm) return [];
  const running = (await hostCmd(['uname', '-r'])).out.trim();
  const list = await pm.available(kernelFlavor(running));
  return list.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true })).slice(0, 60);
}
