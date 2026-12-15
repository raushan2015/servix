// Author: RAUSHAN KUMAR CHAUDHARY
import type { SystemUpdates } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostStat, hostWhich } from '../../host-fs.js';
import { AgentError } from '../../http.js';
import { startHostTask } from '../tasks.js';

/** Per package manager: count pending upgrades (from the local index), refresh the index, upgrade everything. */
interface UpdateDriver {
  key: string;
  count(): Promise<{ available: number; security: number | null }>;
  refresh: string;
  upgrade: string;
  stamp: string[];
}

const lines = (s: string) => s.split('\n').filter((l) => l.trim());

const DRIVERS: Record<string, UpdateDriver> = {
  'apt-get': {
    key: 'apt',
    async count() {
      const r = await hostCmd(['apt-get', '-s', '-o', 'Debug::NoLocking=1', 'dist-upgrade'], 120_000);
      const inst = lines(r.out).filter((l) => l.startsWith('Inst '));
      return { available: inst.length, security: inst.filter((l) => /-security\b/.test(l)).length };
    },
    refresh: 'apt-get update -q',
    // A broken repository must not block upgrades from the working ones: the refresh may fail.
    upgrade: 'apt-get update -q; DEBIAN_FRONTEND=noninteractive apt-get -y -q -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold dist-upgrade && apt-get -y -q autoremove',
    stamp: ['/var/lib/apt/periodic/update-success-stamp', '/var/lib/apt/lists/partial', '/var/cache/apt/pkgcache.bin'],
  },
  dnf: {
    key: 'dnf',
    async count() {
      const r = await hostCmd(['dnf', '-q', '-C', 'check-update'], 180_000);
      const pkgs = lines(r.out).filter((l) => /^\S+\.\S+\s+\S+\s+\S+/.test(l) && !/^(Obsoleting|Security:)/.test(l));
      const sec = await hostCmd(['dnf', '-q', '-C', 'updateinfo', 'list', '--security'], 180_000);
      return { available: pkgs.length, security: sec.code === 0 ? lines(sec.out).length : null };
    },
    refresh: 'dnf -q makecache',
    upgrade: 'dnf -y upgrade --refresh',
    stamp: ['/var/cache/dnf/last_makecache', '/var/cache/dnf'],
  },
  yum: {
    key: 'yum',
    async count() {
      const r = await hostCmd(['yum', '-q', '-C', 'check-update'], 180_000);
      return { available: lines(r.out).filter((l) => /^\S+\.\S+\s+\S+\s+\S+/.test(l)).length, security: null };
    },
    refresh: 'yum -q makecache',
    upgrade: 'yum -y update',
    stamp: ['/var/cache/yum'],
  },
  zypper: {
    key: 'zypper',
    async count() {
      const r = await hostCmd(['zypper', '-q', '--no-refresh', 'lu'], 180_000);
      const p = await hostCmd(['zypper', '-q', '--no-refresh', 'lp', '-g', 'security'], 180_000);
      return { available: lines(r.out).filter((l) => /^v\s*\|/.test(l)).length, security: lines(p.out).filter((l) => /\|\s*security\s*\|/.test(l) && /needed/.test(l)).length };
    },
    refresh: 'zypper -n refresh',
    upgrade: 'zypper -n refresh; zypper -n update',
    stamp: ['/var/cache/zypp/raw'],
  },
  pacman: {
    key: 'pacman',
    async count() {
      // checkupdates (pacman-contrib) uses a temporary database; pacman -Qu only knows the last sync.
      const r = (await hostWhich('checkupdates')) ? await hostCmd(['checkupdates'], 180_000) : await hostCmd(['pacman', '-Qu'], 60_000);
      return { available: lines(r.out).length, security: null };
    },
    refresh: 'pacman -Sy --noconfirm',
    upgrade: 'pacman -Syu --noconfirm',
    stamp: ['/var/lib/pacman/sync'],
  },
  apk: {
    key: 'apk',
    async count() {
      const r = await hostCmd(['apk', 'version', '-l', '<'], 60_000);
      return { available: lines(r.out).filter((l) => l.includes('<')).length, security: null };
    },
    refresh: 'apk update',
    upgrade: 'apk update; apk upgrade --available',
    stamp: ['/var/cache/apk', '/lib/apk/db/installed'],
  },
};

async function driver(): Promise<UpdateDriver | null> {
  const bin = await hostWhich('apt-get', 'dnf', 'yum', 'zypper', 'pacman', 'apk');
  return bin ? (DRIVERS[bin] ?? null) : null;
}

async function stampOf(d: UpdateDriver): Promise<string | null> {
  for (const p of d.stamp) {
    const s = await hostStat(p);
    if (s) return s.mtime.toISOString();
  }
  return null;
}

/** When the package index was last refreshed (cheap: a file time). */
export async function indexCheckedAt(): Promise<string | null> {
  const d = await driver();
  return d ? stampOf(d) : null;
}

let cache: { at: number; db: string; value: Promise<SystemUpdates> } | null = null;

/** Changes whenever a package is installed, upgraded or removed (one stat; any distro). */
async function packageDbStamp(): Promise<string> {
  const r = await hostCmd(['sh', '-c', 'for f in /var/lib/dpkg/status /var/lib/rpm/rpmdb.sqlite /var/lib/rpm/Packages /usr/lib/sysimage/rpm/rpmdb.sqlite /var/lib/pacman/local /lib/apk/db/installed /var/db/xbps; do [ -e "$f" ] && stat -c %Y "$f"; done | tr "\\n" " "'], 10_000);
  return r.out.trim();
}

/**
 * Pending updates from the local package index (cached 10 minutes; cheap to
 * show on every page load). Installing or removing anything drops the cached
 * count, so "6 updates" does not stay on the page after they were installed.
 */
export async function pendingUpdates(fresh = false): Promise<SystemUpdates> {
  const db = await packageDbStamp();
  if (!fresh && cache && cache.db === db && Date.now() - cache.at < 600_000) return cache.value;
  const value = (async (): Promise<SystemUpdates> => {
    const d = await driver();
    if (!d) return { packageManager: null, available: null, security: null, checkedAt: null };
    const c = await d.count().catch(() => ({ available: null, security: null }));
    return { packageManager: d.key, available: c.available, security: c.security, checkedAt: await stampOf(d) };
  })();
  cache = { at: Date.now(), db, value };
  value.catch(() => (cache = null));
  return value;
}

/** Refresh the package index, then count again. */
export async function checkUpdates(): Promise<SystemUpdates> {
  const d = await driver();
  if (!d) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'No supported package manager was found on this server');
  const r = await hostCmd(['sh', '-c', d.refresh], 10 * 60_000);
  const counted = await pendingUpdates(true);
  if (r.code === 0) return counted;
  // Usually one unreachable repository; the others refreshed. Report it, keep the count.
  const errors = `${r.err}\n${r.out}`.split('\n').filter((l) => /^(E|W|Err|Error):?|error/i.test(l.trim())).slice(0, 5).join('\n');
  return { ...counted, warning: errors || 'The package index could not be fully refreshed' };
}

/** Upgrade every package in the background (Update System). */
export async function startUpgrade() {
  const d = await driver();
  if (!d) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'No supported package manager was found on this server');
  cache = null;
  return startHostTask('System upgrade', `${d.upgrade} 2>&1`, 2 * 60 * 60_000);
}
