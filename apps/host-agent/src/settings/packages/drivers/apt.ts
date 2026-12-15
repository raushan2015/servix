// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, PackageOp, UpgradablePackage } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead } from '../../../host-fs.js';
import { fromWall, hostTimeZone } from '../../../host-time.js';
import { collapse, isKernel, lines, q, type PkgDriver } from './types.js';

const NOLOCK = ['-o', 'Debug::NoLocking=1'];
const APT = 'export DEBIAN_FRONTEND=noninteractive; ';
const KEEP_CONF = '-o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold';

/** "Inst pkg [1.0] (1.1 Ubuntu:24.04/noble-security [amd64])" lines of a simulated upgrade. Pure (tested). */
export function parseAptSim(text: string): UpgradablePackage[] {
  const out: UpgradablePackage[] = [];
  for (const l of lines(text)) {
    const m = /^Inst (\S+)(?: \[([^\]]+)\])? \((\S+) ([^[)]*)/.exec(l);
    if (m) out.push({ name: m[1]!, from: m[2] ?? null, to: m[3]!, security: /-security\b/i.test(m[4]!), kernel: isKernel(m[1]!) });
  }
  return out;
}

/** /var/log/apt/history.log transactions (wall time in the host's zone), newest first. Pure (tested). */
export function parseAptHistory(text: string, zone: string): PackageOp[] {
  const blocks: PackageOp[][] = [];
  for (const block of text.split(/\n\s*\n/)) {
    const out: PackageOp[] = [];
    blocks.push(out);
    const d = /^Start-Date:\s*(\d+)-(\d+)-(\d+)\s+(\d+):(\d+):(\d+)/m.exec(block);
    if (!d) continue;
    const at = fromWall(zone, +d[1]!, +d[2]!, +d[3]!, +d[4]!, +d[5]!, +d[6]!).toISOString();
    const ok = !/^Error:/m.test(block);
    for (const [key, action] of [['Install', 'install'], ['Upgrade', 'upgrade'], ['Downgrade', 'downgrade'], ['Reinstall', 'reinstall'], ['Remove', 'remove'], ['Purge', 'purge']] as const) {
      const line = new RegExp(`^${key}: (.*)$`, 'm').exec(block)?.[1];
      if (!line) continue;
      // "name:arch (ver)", "name:arch (old, new)", "name:arch (ver, automatic)"; skip automatically pulled-in dependencies.
      const pkgs = [...line.matchAll(/([^\s,:]+)(?::\S+)? \(([^)]*)\)/g)]
        .filter((m) => !(action === 'install' && /automatic/.test(m[2]!)))
        .map((m) => {
          const v = m[2]!.split(',').map((x) => x.trim());
          return { name: m[1]!, version: (action === 'upgrade' || action === 'downgrade' ? v[1] : v[0]) ?? null };
        });
      out.push(...collapse(at, action, pkgs, ok));
    }
  }
  return blocks.reverse().flat();
}

/** Debian, Ubuntu and derivatives. */
export const apt: PkgDriver = {
  key: 'apt',
  toolName: 'APT',
  async version() {
    return /apt (\S+)/.exec((await hostCmd(['apt-get', '--version'])).out)?.[1] ?? null;
  },
  async installed() {
    const r = await hostCmd(['dpkg-query', '-W', '-f', '${db:Status-Abbrev}\\t${Package}\\t${Version}\\n'], 60_000);
    return lines(r.out)
      .filter((l) => l.startsWith('ii'))
      .map((l) => {
        const [, name, version] = l.split('\t');
        return { name: name!, version: version ?? '' };
      });
  },
  async residual() {
    const r = await hostCmd(['dpkg-query', '-W', '-f', '${db:Status-Abbrev}\\n'], 60_000);
    return lines(r.out).filter((l) => l.startsWith('rc')).length;
  },
  async search(term) {
    const r = await hostCmd(['apt-cache', 'search', '--names-only', term], 30_000);
    const hits = lines(r.out)
      .map((l) => /^(\S+) - (.*)$/.exec(l))
      .filter((m): m is RegExpExecArray => !!m)
      .sort((a, b) => Number(b[1] === term) - Number(a[1] === term) || a[1]!.length - b[1]!.length)
      .slice(0, 40);
    if (!hits.length) return [];
    const pol = (await hostCmd(['apt-cache', 'policy', ...hits.map((h) => h[1]!)], 30_000)).out;
    const ver = new Map<string, { inst: string | null; cand: string }>();
    for (const chunk of pol.split(/\n(?=\S)/)) {
      const name = /^(\S+):/.exec(chunk)?.[1];
      const inst = /Installed: (\S+)/.exec(chunk)?.[1];
      const cand = /Candidate: (\S+)/.exec(chunk)?.[1];
      if (name) ver.set(name, { inst: inst && inst !== '(none)' ? inst : null, cand: cand ?? '' });
    }
    return hits.map((m): PackageInfo => {
      const v = ver.get(m[1]!);
      return { name: m[1]!, summary: m[2]!, version: v?.cand || v?.inst || '', installed: !!v?.inst, installedVersion: v?.inst ?? null };
    });
  },
  async upgradable() {
    return parseAptSim((await hostCmd(['apt-get', '-s', ...NOLOCK, 'dist-upgrade'], 120_000)).out);
  },
  changelog: (n) => `apt-get changelog '${n}' 2>&1 | head -n 400`,
  async history() {
    const text = ((await hostRead('/var/log/apt/history.log.1')) ?? '') + '\n\n' + ((await hostRead('/var/log/apt/history.log')) ?? '');
    return parseAptHistory(text, await hostTimeZone()).slice(0, 60);
  },
  install: (n) => `${APT}apt-get update -q || true; apt-get install -y -q ${KEEP_CONF} ${q(n)}`,
  remove: (n, purge) => `${APT}apt-get ${purge ? 'purge' : 'remove'} -y -q ${q(n)}`,
  upgrade: (n) => `${APT}apt-get install -y -q --only-upgrade ${KEEP_CONF} ${q(n)}`,
  dryRun: 'apt-get -s -o Debug::NoLocking=1 dist-upgrade',
  cacheDirs: ['/var/cache/apt/archives'],
  cleanCache: 'apt-get clean && echo "Package cache cleared."',
  old: {
    label: 'Residual configs',
    async count() {
      const n = await apt.residual();
      return n == null ? null : { count: n, bytes: null };
    },
    clean: `${APT}pk=$(dpkg-query -W -f '\${db:Status-Abbrev} \${Package}\\n' | awk '/^rc/ {print $2}'); if [ -n "$pk" ]; then dpkg --purge $pk; else echo "Nothing to purge."; fi`,
  },
  unused: {
    async count() {
      const r = await hostCmd(['apt-get', '-s', ...NOLOCK, 'autoremove'], 60_000);
      return r.code === 0 ? lines(r.out).filter((l) => l.startsWith('Remv ')).length : null;
    },
    clean: `${APT}apt-get -y -q autoremove`,
  },
  popular: { nginx: ['nginx'], docker: ['docker-ce', 'docker.io'], python3: ['python3'], git: ['git'], vim: ['vim'], htop: ['htop'] },
};
