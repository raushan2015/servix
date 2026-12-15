// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackagesOverview, UpgradablePackage } from '@servix/types';
import { parseOsRelease } from '../../collectors/system.js';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWhich } from '../../host-fs.js';
import { hostPackageManager } from '../install-package.js';
import { lastPackageChange } from '../security/security-updates.js';
import { pkgDriver } from './drivers/index.js';
import { repoBackend } from './repos/index.js';
import { indexCheckedAt, pendingUpdates } from './updates.js';

interface Slow {
  upgradable: UpgradablePackage[];
  old: { count: number; bytes: number | null } | null;
  unused: number | null;
}
let slow: { key: string; value: Promise<Slow> } | null = null;

/** Simulations (pending upgrades, cleanup counts), redone when the package database or index changes. */
async function slowParts(): Promise<Slow | null> {
  const d = await pkgDriver();
  if (!d) return null;
  const key = `${await lastPackageChange()}|${await indexCheckedAt()}`;
  if (slow?.key !== key) {
    const value = Promise.all([d.upgradable(), d.old.count().catch(() => null), d.unused.count().catch(() => null)]).then(([upgradable, old, unused]) => ({ upgradable, old, unused }));
    slow = { key, value };
    value.catch(() => (slow = null));
  }
  return slow.value;
}

export const upgradableCached = async (): Promise<UpgradablePackage[]> => (await slowParts())?.upgradable ?? [];
export const forgetUpgradable = () => (slow = null);

/** Bytes used under these folders (0 when missing). */
async function du(dirs: string[]): Promise<number | null> {
  const r = await hostCmd(['sh', '-c', 'du -sb "$@" 2>/dev/null | awk "{s+=\\$1} END {print s+0}"', 'sh', ...dirs], 60_000);
  return r.code === 0 ? Number(r.out.trim()) : null;
}

async function rootDisk(): Promise<PackagesOverview['disk']> {
  const r = await hostCmd(['df', '-P', '-B1', '/']);
  const f = r.out.split('\n')[1]?.split(/\s+/);
  return f && f.length >= 6 ? { totalBytes: Number(f[1]), freeBytes: Number(f[3]), mount: f[5]! } : null;
}

/** Packages & Updates: tool, OS, counts, repositories, history, cleanup sizes. */
export async function packagesOverview(): Promise<PackagesOverview> {
  const [d, pm, osText, disk] = await Promise.all([pkgDriver(), hostPackageManager(), hostRead('/etc/os-release'), rootDisk()]);
  const os = parseOsRelease(osText);
  const osInfo = { name: os.NAME ?? 'Linux', version: os.VERSION_ID ?? null, pretty: os.PRETTY_NAME ?? os.NAME ?? 'Linux' };
  const repos = await (repoBackend(pm)?.list() ?? Promise.resolve([])).catch(() => []);
  if (!d) {
    return { packageManager: pm, supported: false, toolName: pm, toolVersion: null, os: osInfo, updates: { ...(await pendingUpdates()), regular: null, kernel: null }, installed: null, residual: null, lastUpgrade: await lastPackageChange(), disk, repos, history: [], cache: { cacheBytes: null, oldCount: null, oldBytes: null, oldLabel: 'Old packages', unused: null }, popular: {}, ppa: false };
  }
  const [version, installed, residual, parts, checkedAt, history, cacheBytes, ppa] = await Promise.all([
    d.version(),
    d.installed(),
    d.residual(),
    slowParts().catch(() => null),
    indexCheckedAt(),
    d.history().catch(() => []),
    du(d.cacheDirs),
    d.key === 'apt' ? hostWhich('add-apt-repository') : Promise.resolve(null),
  ]);
  const upg = parts?.upgradable ?? null;
  const old = parts?.old ?? null;
  const unused = parts?.unused ?? null;
  const have = new Map(installed.map((p) => [p.name, p.version]));
  const popular = Object.fromEntries(Object.entries(d.popular).map(([k, names]) => [k, names.map((n) => have.get(n)).find((v) => v != null) ?? null]));
  return {
    packageManager: d.key,
    supported: true,
    toolName: d.toolName,
    toolVersion: version,
    os: osInfo,
    updates: { packageManager: d.key, checkedAt, available: upg ? upg.length : null, security: upg ? upg.filter((u) => u.security).length : null, regular: upg ? upg.filter((u) => !u.security).length : null, kernel: upg ? upg.filter((u) => u.kernel).length : null },
    installed: installed.length,
    residual,
    lastUpgrade: history.find((h) => h.action === 'upgrade')?.at ?? (await lastPackageChange()),
    disk,
    repos,
    history: history.slice(0, 30),
    cache: { cacheBytes, oldCount: old?.count ?? null, oldBytes: old?.bytes ?? null, oldLabel: d.old.label, unused },
    popular,
    ppa: !!ppa,
  };
}
