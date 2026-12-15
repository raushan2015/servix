// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, PackageManagerKey, PackageOp, UpgradablePackage } from '@servix/types';

/** One package manager, as Packages & Updates drives it. Scripts run with sh -c on the host. */
export interface PkgDriver {
  key: PackageManagerKey;
  toolName: string;
  version(): Promise<string | null>;
  /** Installed packages; `residual` = removed with configuration left (apt "rc"). */
  installed(): Promise<{ name: string; version: string }[]>;
  residual(): Promise<number | null>;
  search(q: string): Promise<PackageInfo[]>;
  upgradable(): Promise<UpgradablePackage[]>;
  /** Shell script printing a package's changelog, or null when the tool has none. */
  changelog: ((name: string) => string) | null;
  history(): Promise<PackageOp[]>;
  install(names: string[]): string;
  remove(names: string[], purge: boolean): string;
  upgrade(names: string[]): string;
  /** Prints what a full upgrade would do, changing nothing. */
  dryRun: string;
  cacheDirs: string[];
  cleanCache: string;
  old: { label: string; count(): Promise<{ count: number; bytes: number | null } | null>; clean: string | null };
  unused: { count(): Promise<number | null>; clean: string | null };
  /** Popular package → names it goes by here (first installed one wins). */
  popular: Record<string, string[]>;
}

/** Quote package names for sh (names are validated before they get here). */
export const q = (names: string[]) => names.map((n) => `'${n.replace(/'/g, '')}'`).join(' ');
export const lines = (s: string) => s.split('\n').filter((l) => l.trim());

/** Kernel packages on any distro. */
export const isKernel = (name: string) => /^(linux-(image|headers|modules|generic|virtual|signed|lts|zen|hardened|virt|firmware)|linux$|kernel(-core|-modules.*|-default|-devel|-headers|-lts|-virt)?$)/.test(name);

/**
 * Collapse a transaction into history rows: a few packages each, or one
 * "<n> packages" row for big upgrades.
 */
export function collapse(at: string, action: PackageOp['action'], pkgs: { name: string; version: string | null }[], ok = true): PackageOp[] {
  if (!pkgs.length) return [];
  if (pkgs.length > 3) return [{ action, package: `${pkgs.length} packages`, version: null, ok, at }];
  return pkgs.map((p) => ({ action, package: p.name, version: p.version, ok, at }));
}
