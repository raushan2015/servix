// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, UpgradablePackage } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { isKernel, lines, q, type PkgDriver } from './types.js';

/** "nginx-1.26.1-r0" → name + version (apk names can contain dashes). Pure (tested). */
export function splitApk(s: string): { name: string; version: string } | null {
  const m = /^(.+)-(\d[^-]*-r\d+)$/.exec(s);
  return m ? { name: m[1]!, version: m[2]! } : null;
}

/** Alpine Linux. */
export const apk: PkgDriver = {
  key: 'apk',
  toolName: 'APK',
  async version() {
    return /apk-tools (\S+)/.exec((await hostCmd(['apk', '--version'])).out)?.[1] ?? null;
  },
  async installed() {
    return lines((await hostCmd(['apk', 'info', '-v'], 60_000)).out)
      .map(splitApk)
      .filter((p): p is { name: string; version: string } => !!p);
  },
  residual: async () => null,
  async search(term) {
    const [r, inst] = await Promise.all([hostCmd(['apk', 'search', '-v', '-d', term], 60_000), apk.installed()]);
    const have = new Map(inst.map((p) => [p.name, p.version]));
    return lines(r.out)
      .map((l) => {
        const [id, ...rest] = l.split(' - ');
        const p = splitApk(id ?? '');
        return p ? ({ name: p.name, version: p.version, summary: rest.join(' - '), installed: have.has(p.name), installedVersion: have.get(p.name) ?? null } as PackageInfo) : null;
      })
      .filter((p): p is PackageInfo => !!p)
      .sort((a, b) => Number(b.name === term) - Number(a.name === term) || a.name.length - b.name.length)
      .slice(0, 40);
  },
  async upgradable() {
    return lines((await hostCmd(['apk', 'version', '-l', '<'], 60_000)).out)
      .map((l) => /^(\S+)\s+<\s+(\S+)/.exec(l))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m): UpgradablePackage | null => {
        const p = splitApk(m[1]!);
        return p ? { name: p.name, from: p.version, to: m[2]!, security: false, kernel: isKernel(p.name) } : null;
      })
      .filter((u): u is UpgradablePackage => !!u);
  },
  changelog: null,
  history: async () => [],
  install: (n) => `apk update; apk add ${q(n)}`,
  remove: (n, purge) => `apk del ${purge ? '--purge ' : ''}${q(n)}`,
  upgrade: (n) => `apk add -u ${q(n)}`,
  dryRun: 'apk upgrade --simulate --available',
  cacheDirs: ['/var/cache/apk'],
  cleanCache: 'apk cache clean 2>&1 || echo "No package cache is configured (/etc/apk/cache)."',
  old: { label: 'Old packages', count: async () => null, clean: null },
  unused: { count: async () => null, clean: null },
  popular: { nginx: ['nginx'], docker: ['docker'], python3: ['python3'], git: ['git'], vim: ['vim'], htop: ['htop'] },
};
