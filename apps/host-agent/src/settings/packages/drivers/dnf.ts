// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, PackageOp, UpgradablePackage } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead } from '../../../host-fs.js';
import { oldKernels, rpmChangelog, rpmInstalled } from './rpm-common.js';
import { collapse, isKernel, lines, q, type PkgDriver } from './types.js';

/** `dnf/yum check-update` rows: "name.arch  version  repo". Pure (tested). */
export function parseCheckUpdate(text: string): { name: string; to: string; repo: string }[] {
  const out: { name: string; to: string; repo: string }[] = [];
  for (const l of lines(text)) {
    if (/^(Obsoleting|Last metadata|Security:|Loaded plugins)/.test(l)) break;
    const m = /^(\S+)\.(\w+)\s+(\S+)\s+(\S+)\s*$/.exec(l);
    if (m) out.push({ name: m[1]!, to: m[3]!, repo: m[4]! });
  }
  return out;
}

/**
 * dnf.rpm.log / yum.log lines → history, grouped per minute. Pure (tested).
 * "2024-05-01T10:20:31+0000 SUBDEBUG Upgraded: nginx-1:1.24.0-1.fc40.x86_64"
 * "May 01 10:20:31 Installed: nginx-1.20.1-1.el7.x86_64"
 */
export function parseRpmLog(text: string, year = new Date().getFullYear()): PackageOp[] {
  const groups = new Map<string, { at: string; action: PackageOp['action']; pkgs: { name: string; version: string | null }[] }>();
  const ACTIONS: Record<string, PackageOp['action']> = { Installed: 'install', Install: 'install', Upgraded: 'upgrade', Upgrade: 'upgrade', Erased: 'remove', Erase: 'remove', Removed: 'remove', Downgraded: 'downgrade', Downgrade: 'downgrade', Reinstalled: 'reinstall', Reinstall: 'reinstall' };
  for (const l of lines(text)) {
    const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:[+-]\d{4}|Z)?|\w{3} \d\d \d\d:\d\d:\d\d)\s+(?:\w+\s+)?(Installed|Install|Upgraded|Upgrade|Erased|Erase|Removed|Downgraded|Downgrade|Reinstalled|Reinstall): (\S+)/.exec(l);
    if (!m) continue;
    const iso = m[1]!.includes('T') ? m[1]!.replace(/([+-]\d\d)(\d\d)$/, '$1:$2') : `${m[1]} ${year}`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    // "nginx-1:1.24.0-1.fc40.x86_64" → name + version-release.
    const p = /^(.+)-((?:\d+:)?[^-]+-[^-]+?)(?:\.(?:noarch|x86_64|aarch64|i686|armv7hl|ppc64le|s390x|src))?$/.exec(m[3]!);
    const action = ACTIONS[m[2]!]!;
    const key = `${d.toISOString().slice(0, 16)} ${action}`;
    const g = groups.get(key) ?? { at: d.toISOString(), action, pkgs: [] };
    g.pkgs.push({ name: p?.[1] ?? m[3]!, version: p?.[2] ?? null });
    groups.set(key, g);
  }
  return [...groups.values()].reverse().flatMap((g) => collapse(g.at, g.action, g.pkgs));
}

function rpmDriver(tool: 'dnf' | 'yum'): PkgDriver {
  const self: PkgDriver = {
    key: tool,
    toolName: tool.toUpperCase(),
    async version() {
      const out = (await hostCmd([tool, '--version'])).out;
      return /(\d+\.\d+(?:\.\d+)?)/.exec(out)?.[1] ?? null;
    },
    installed: rpmInstalled,
    residual: async () => null,
    async search(term) {
      const r = await hostCmd([tool, '-q', '-C', 'search', term], 120_000);
      const hits = new Map<string, string>();
      for (const l of lines(r.out)) {
        const m = /^\s*(\S+?)\.(\w+)\s*(?::|\t)\s*(.*)$/.exec(l);
        if (m && !hits.has(m[1]!)) hits.set(m[1]!, m[3]!);
      }
      const names = [...hits.keys()].sort((a, b) => Number(b === term) - Number(a === term) || a.length - b.length).slice(0, 40);
      if (!names.length) return [];
      const inst = new Map((await rpmInstalled()).map((p) => [p.name, p.version]));
      const vq = await hostCmd([tool, '-q', '-C', 'repoquery', '--latest-limit', '1', '--qf', '%{name} %{version}-%{release}\\n', ...names], 120_000);
      const ver = new Map(lines(vq.out).map((l) => l.split(' ') as [string, string]));
      return names.map((n): PackageInfo => ({ name: n, summary: hits.get(n) ?? '', version: ver.get(n) ?? inst.get(n) ?? '', installed: inst.has(n), installedVersion: inst.get(n) ?? null }));
    },
    async upgradable() {
      const [cu, sec, inst] = await Promise.all([hostCmd([tool, '-q', '-C', 'check-update'], 180_000), hostCmd([tool, '-q', '-C', 'updateinfo', 'list', '--security'], 180_000), rpmInstalled()]);
      const secNames = new Set(lines(sec.out).map((l) => /\s(\S+?)-\d[^\s]*\.\w+$/.exec(l)?.[1]).filter(Boolean));
      const have = new Map(inst.map((p) => [p.name, p.version]));
      return parseCheckUpdate(cu.out).map((u): UpgradablePackage => ({ name: u.name, from: have.get(u.name) ?? null, to: u.to, security: secNames.has(u.name), kernel: isKernel(u.name) }));
    },
    changelog: rpmChangelog,
    async history() {
      const text = (await hostRead('/var/log/dnf.rpm.log')) ?? (await hostRead('/var/log/yum.log')) ?? '';
      return parseRpmLog(text).slice(0, 60);
    },
    install: (n) => `${tool} -y install ${q(n)}`,
    remove: (n) => `${tool} -y remove ${q(n)}`,
    upgrade: (n) => `${tool} -y upgrade ${q(n)}`,
    dryRun: `${tool} -C check-update; ${tool} -C upgrade --assumeno 2>&1 | tail -n +1`,
    cacheDirs: [`/var/cache/${tool}`],
    cleanCache: `${tool} clean packages`,
    old: { label: 'Old kernels', count: () => oldKernels(['kernel-core', 'kernel']), clean: tool === 'dnf' ? 'dnf -y remove --oldinstallonly || echo "No old kernels to remove."' : 'package-cleanup -y --oldkernels --count=1' },
    unused: {
      async count() {
        if (tool !== 'dnf') return null;
        const r = await hostCmd(['dnf', '-q', '-C', 'repoquery', '--unneeded'], 120_000);
        return r.code === 0 ? lines(r.out).length : null;
      },
      clean: tool === 'dnf' ? 'dnf -y autoremove' : null,
    },
    popular: { nginx: ['nginx'], docker: ['docker-ce', 'moby-engine', 'docker'], python3: ['python3'], git: ['git'], vim: ['vim-enhanced', 'vim'], htop: ['htop'] },
  };
  return self;
}

export const dnf = rpmDriver('dnf');
export const yum = rpmDriver('yum');
