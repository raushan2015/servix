// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, PackageOp, UpgradablePackage } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWhich } from '../../../host-fs.js';
import { collapse, isKernel, lines, q, type PkgDriver } from './types.js';

/** `pacman -Ss` pairs: "extra/nginx 1.26.1-1 [installed]" + indented description. Pure (tested). */
export function parsePacmanSearch(text: string): PackageInfo[] {
  const out: PackageInfo[] = [];
  const ls = text.split('\n');
  for (let i = 0; i < ls.length; i++) {
    const m = /^\S+\/(\S+) (\S+)(.*)$/.exec(ls[i]!);
    if (!m) continue;
    const inst = /\[installed(?:: ([^\]]+))?\]/.exec(m[3]!);
    out.push({ name: m[1]!, version: m[2]!, summary: (ls[i + 1] ?? '').trim(), installed: !!inst, installedVersion: inst ? (inst[1] ?? m[2]!) : null });
  }
  return out;
}

/** /var/log/pacman.log "[2024-05-01T10:20:31+0000] [ALPM] upgraded nginx (1.24-1 -> 1.26-1)". Pure (tested). */
export function parsePacmanLog(text: string): PackageOp[] {
  const groups = new Map<string, { at: string; action: PackageOp['action']; pkgs: { name: string; version: string | null }[] }>();
  for (const l of lines(text)) {
    const m = /^\[([^\]]+)\] \[ALPM\] (installed|upgraded|removed|downgraded|reinstalled) (\S+) \(([^)]*)\)/.exec(l);
    if (!m) continue;
    const d = new Date(m[1]!.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
    if (Number.isNaN(d.getTime())) continue;
    const action = ({ installed: 'install', upgraded: 'upgrade', removed: 'remove', downgraded: 'downgrade', reinstalled: 'reinstall' } as const)[m[2] as 'installed'];
    const v = m[4]!.split(' -> ');
    const key = `${m[1]!.slice(0, 16)} ${action}`;
    const g = groups.get(key) ?? { at: d.toISOString(), action, pkgs: [] };
    g.pkgs.push({ name: m[3]!, version: v[v.length - 1] ?? null });
    groups.set(key, g);
  }
  return [...groups.values()].reverse().flatMap((g) => collapse(g.at, g.action, g.pkgs));
}

/** Arch Linux, Manjaro, EndeavourOS. */
export const pacman: PkgDriver = {
  key: 'pacman',
  toolName: 'Pacman',
  async version() {
    return /v(\d+\.\d+(?:\.\d+)?)/.exec((await hostCmd(['pacman', '--version'])).out)?.[1] ?? null;
  },
  async installed() {
    return lines((await hostCmd(['pacman', '-Q'], 60_000)).out).map((l) => {
      const [name, version] = l.split(' ');
      return { name: name!, version: version ?? '' };
    });
  },
  residual: async () => null,
  async search(term) {
    const hits = parsePacmanSearch((await hostCmd(['pacman', '-Ss', term], 60_000)).out);
    return hits.sort((a, b) => Number(b.name === term) - Number(a.name === term) || a.name.length - b.name.length).slice(0, 40);
  },
  async upgradable() {
    const r = (await hostWhich('checkupdates')) ? await hostCmd(['checkupdates'], 180_000) : await hostCmd(['pacman', '-Qu'], 60_000);
    return lines(r.out)
      .map((l) => /^(\S+) (\S+) -> (\S+)/.exec(l))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m): UpgradablePackage => ({ name: m[1]!, from: m[2]!, to: m[3]!, security: false, kernel: isKernel(m[1]!) }));
  },
  changelog: (n) => `pacman -Qc '${n}' 2>&1 || echo "Arch packages rarely ship a changelog. See https://archlinux.org/packages/?q=${n}"`,
  async history() {
    return parsePacmanLog((await hostRead('/var/log/pacman.log')) ?? '').slice(0, 60);
  },
  install: (n) => `pacman -S --noconfirm --needed ${q(n)}`,
  remove: (n, purge) => `pacman -R${purge ? 'ns' : ''} --noconfirm ${q(n)}`,
  upgrade: (n) => `pacman -S --noconfirm ${q(n)}`,
  dryRun: 'checkupdates 2>/dev/null || pacman -Qu',
  cacheDirs: ['/var/cache/pacman/pkg'],
  cleanCache: 'pacman -Scc --noconfirm',
  old: {
    label: 'Old cached versions',
    async count() {
      if (!(await hostWhich('paccache'))) return null;
      const r = await hostCmd(['paccache', '-dk1', '-v'], 60_000);
      const files = lines(r.out).filter((l) => l.startsWith('/'));
      const size = /disk space saved: ([\d.]+) (\w+)/.exec(r.out);
      const mult: Record<string, number> = { B: 1, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 };
      return { count: files.length, bytes: size ? Math.round(Number(size[1]) * (mult[size[2]!] ?? 1)) : null };
    },
    clean: 'if command -v paccache >/dev/null; then paccache -rk1; else echo "paccache (pacman-contrib) is not installed."; exit 1; fi',
  },
  unused: {
    async count() {
      return lines((await hostCmd(['pacman', '-Qdtq'])).out).length;
    },
    clean: 'pk=$(pacman -Qdtq); if [ -n "$pk" ]; then pacman -Rns --noconfirm $pk; else echo "Nothing to remove."; fi',
  },
  popular: { nginx: ['nginx'], docker: ['docker'], python3: ['python'], git: ['git'], vim: ['vim'], htop: ['htop'] },
};
