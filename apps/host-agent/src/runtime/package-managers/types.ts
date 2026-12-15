// Author: RAUSHAN KUMAR CHAUDHARY
import type { Prerequisite } from '@servix/ai';
import type { PackageManagerKey } from '@servix/types';

/**
 * One Linux package manager. `names` maps
 * Servix's generic prerequisite names to this manager's package names;
 * null = not packaged there.
 */
export interface PackageManager {
  key: PackageManagerKey;
  /** Command whose presence means this manager is usable. */
  bin: string;
  /** Refresh the package index (run once before installing). */
  refresh: string | null;
  install: (pkgs: string[]) => string;
  /** Several names = the prerequisite plus libraries the manager does not pull in itself. */
  names: Record<Prerequisite, string | string[] | null>;
  /** Distro Node.js packages, used where the official build can't run (musl). */
  node?: string[];
}

export const definePackageManager = (p: PackageManager) => p;

/** Quote a package name for the shell (names come from our own tables, but stay safe). */
export const pkgList = (pkgs: string[]) => pkgs.map((p) => `'${p.replace(/'/g, '')}'`).join(' ');
