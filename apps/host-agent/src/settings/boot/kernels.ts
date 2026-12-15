// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootEntry, BootKernel } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostStat } from '../../host-fs.js';
import type { KernelPackages } from './packages.js';

/**
 * Longterm kernel series: kernel.org LTS branches plus the GA kernels of
 * Ubuntu LTS releases (6.8 = 24.04), which get years of distro support.
 */
const LTS = new Set(['4.14', '4.19', '5.4', '5.10', '5.15', '6.1', '6.6', '6.8', '6.12', '6.18']);

export const kernelSeries = (v: string) => /^(\d+\.\d+)/.exec(v)?.[1] ?? '';

/** "6.8.0-31-generic" → "generic"; "" when the version has no flavour suffix. */
export const kernelFlavor = (v: string) => /-([a-z][a-z0-9]*)$/i.exec(v)?.[1] ?? '';

/** The image file for a version, wherever this distro keeps it. */
async function imageOf(v: string): Promise<string | null> {
  for (const p of [`/boot/vmlinuz-${v}`, `/boot/vmlinux-${v}`, `/boot/kernel-${v}`, `/boot/Image-${v}`, `/usr/lib/modules/${v}/vmlinuz`, `/lib/modules/${v}/vmlinuz`]) {
    if (await hostStat(p)) return p;
  }
  return null;
}

/**
 * Installed kernels = /lib/modules/<version> with a kernel image, plus the
 * running one (Unraid's image is /boot/bzimage). Newest first.
 */
export async function listKernels(entries: BootEntry[], defaultId: string | null, pkgs: KernelPackages | null): Promise<BootKernel[]> {
  const running = (await hostCmd(['uname', '-r'])).out.trim();
  const r = await hostCmd(['sh', '-c', 'ls -1 /lib/modules 2>/dev/null || ls -1 /usr/lib/modules 2>/dev/null']);
  const versions = [...new Set([running, ...r.out.split('\n').map((s) => s.trim()).filter(Boolean)])];
  const defaultKernel = entries.find((e) => e.id === defaultId)?.kernel ?? null;
  const out: BootKernel[] = [];
  for (const v of versions) {
    const image = await imageOf(v);
    if (!image && v !== running) continue;
    const s = (image && (await hostStat(image))) || (await hostStat(`/lib/modules/${v}`)) || (await hostStat(`/usr/lib/modules/${v}`));
    out.push({
      version: v,
      type: LTS.has(kernelSeries(v)) ? 'LTS' : 'Stable',
      installedAt: s ? s.mtime.toISOString() : null,
      running: v === running,
      isDefault: defaultKernel ? defaultKernel === v : v === running,
      package: image && pkgs ? await pkgs.owner(image) : null,
      entryId: entries.find((e) => e.kernel === v && !/recovery|rescue|fallback/i.test(e.title))?.id ?? null,
    });
  }
  return out.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
}
