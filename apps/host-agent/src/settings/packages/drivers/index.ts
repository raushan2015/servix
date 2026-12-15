// Author: RAUSHAN KUMAR CHAUDHARY
import { hostWhich } from '../../../host-fs.js';
import { apk } from './apk.js';
import { apt } from './apt.js';
import { dnf, yum } from './dnf.js';
import { pacman } from './pacman.js';
import type { PkgDriver } from './types.js';
import { zypper } from './zypper.js';

export type { PkgDriver } from './types.js';

const BY_BIN: Record<string, PkgDriver> = { 'apt-get': apt, dnf, yum, zypper, pacman, apk };

let cached: { at: number; value: PkgDriver | null } | null = null;

/** The host's package manager, when Packages & Updates can drive it. */
export async function pkgDriver(): Promise<PkgDriver | null> {
  if (cached && Date.now() - cached.at < 300_000) return cached.value;
  const bin = await hostWhich('apt-get', 'dnf', 'yum', 'zypper', 'pacman', 'apk');
  const value = bin ? (BY_BIN[bin] ?? null) : null;
  cached = { at: Date.now(), value };
  return value;
}
