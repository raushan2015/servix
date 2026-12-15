// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, PackageOp, UpgradablePackage } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead } from '../../../host-fs.js';
import { oldKernels, rpmChangelog, rpmInstalled } from './rpm-common.js';
import { collapse, isKernel, lines, q, type PkgDriver } from './types.js';

/** zypper's "a | b | c" tables → rows of trimmed cells (header and rule lines dropped). Pure (tested). */
export function zypperTable(text: string): string[][] {
  const rows = lines(text).filter((l) => l.includes('|') && !/^[-+]+$/.test(l.replace(/\s/g, '')));
  return rows.slice(1).map((l) => l.split('|').map((c) => c.trim()));
}

/** /var/log/zypp/history: "2024-05-01 10:20:31|install|nginx|1.24.0-1.1|x86_64|root@host|repo|…". Pure (tested). */
export function parseZyppHistory(text: string): PackageOp[] {
  const groups = new Map<string, { at: string; action: PackageOp['action']; pkgs: { name: string; version: string | null }[] }>();
  for (const l of lines(text)) {
    if (l.startsWith('#')) continue;
    const [when, act, name, version] = l.split('|');
    if (!when || !name || (act !== 'install' && act !== 'remove ' && act !== 'remove')) continue;
    const d = new Date(when.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) continue;
    const action: PackageOp['action'] = act.trim() === 'install' ? 'install' : 'remove';
    const key = `${when.slice(0, 16)} ${action}`;
    const g = groups.get(key) ?? { at: d.toISOString(), action, pkgs: [] };
    g.pkgs.push({ name, version: version ?? null });
    groups.set(key, g);
  }
  return [...groups.values()].reverse().flatMap((g) => collapse(g.at, g.action, g.pkgs));
}

/** openSUSE, SUSE Linux Enterprise. */
export const zypper: PkgDriver = {
  key: 'zypper',
  toolName: 'Zypper',
  async version() {
    return /(\d+\.\d+(?:\.\d+)?)/.exec((await hostCmd(['zypper', '--version'])).out)?.[1] ?? null;
  },
  installed: rpmInstalled,
  residual: async () => null,
  async search(term) {
    const r = await hostCmd(['zypper', '-q', '--no-refresh', 'se', '-s', term], 120_000);
    const seen = new Map<string, PackageInfo>();
    for (const c of zypperTable(r.out)) {
      const [s, name, type, version] = c;
      if (!name || type !== 'package' || seen.has(name)) continue;
      seen.set(name, { name, version: version ?? '', summary: '', installed: /^i/.test(s ?? ''), installedVersion: /^i/.test(s ?? '') ? (version ?? null) : null });
    }
    return [...seen.values()].slice(0, 40);
  },
  async upgradable() {
    const r = await hostCmd(['zypper', '-q', '--no-refresh', 'lu'], 180_000);
    return zypperTable(r.out).map((c): UpgradablePackage => ({ name: c[2] ?? '', from: c[3] ?? null, to: c[4] ?? '', security: false, kernel: isKernel(c[2] ?? '') })).filter((u) => u.name);
  },
  changelog: rpmChangelog,
  async history() {
    return parseZyppHistory((await hostRead('/var/log/zypp/history')) ?? '').slice(0, 60);
  },
  install: (n) => `zypper -n install ${q(n)}`,
  remove: (n, purge) => `zypper -n remove ${purge ? '--clean-deps ' : ''}${q(n)}`,
  upgrade: (n) => `zypper -n update ${q(n)}`,
  dryRun: 'zypper -n --no-refresh update --dry-run',
  cacheDirs: ['/var/cache/zypp/packages'],
  cleanCache: 'zypper -n clean',
  old: { label: 'Old kernels', count: () => oldKernels(['kernel-default']), clean: 'zypper -n purge-kernels' },
  unused: {
    async count() {
      const r = await hostCmd(['zypper', '-q', '--no-refresh', 'packages', '--unneeded'], 120_000);
      return r.code === 0 ? zypperTable(r.out).length : null;
    },
    clean: `pk=$(zypper -q --no-refresh packages --unneeded | awk -F'|' 'NR>2 {gsub(/ /, "", $3); print $3}' | sort -u); if [ -n "$pk" ]; then zypper -n remove $pk; else echo "Nothing to remove."; fi`,
  },
  popular: { nginx: ['nginx'], docker: ['docker'], python3: ['python3'], git: ['git'], vim: ['vim'], htop: ['htop'] },
};
