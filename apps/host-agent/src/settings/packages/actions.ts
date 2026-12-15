// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, PackageInfo, UpgradablePackage } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { AgentError, bad } from '../../http.js';
import { startHostTask } from '../tasks.js';
import { pkgDriver, type PkgDriver } from './drivers/index.js';
import { forgetUpgradable, upgradableCached } from './overview.js';
import { startUpgrade } from './updates.js';

const NAME = /^[A-Za-z0-9][A-Za-z0-9+._@-]{0,127}(:[a-z0-9]+)?$/;
/** Removing these would break the package manager, boot, logins or Servix's containers. */
const PROTECTED = /^(apt|dpkg|libc6|libc-bin|base-files|base-passwd|bash|coreutils|util-linux|login|passwd|systemd|systemd-sysv|init|sysvinit-core|openrc|rpm|dnf|dnf5|yum|zypper|libzypp|pacman|apk-tools|glibc|musl|busybox|filesystem|linux-image-.*|linux|kernel(-core)?|kernel-default|docker|docker-ce|docker\.io|docker-engine|moby-engine|containerd(\.io)?|runc|sudo)$/;

async function driver(): Promise<PkgDriver> {
  const d = await pkgDriver();
  if (!d) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'No supported package manager (apt, dnf, yum, zypper, pacman, apk) was found on this server');
  return d;
}

function names(v: unknown): string[] {
  const list = (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string').map((x) => x.trim());
  if (!list.length || list.length > 50 || list.some((n) => !NAME.test(n))) throw bad('INVALID_INPUT', 'Package names: letters, digits and + . _ - (up to 50)');
  return [...new Set(list)];
}

function task(title: string, script: string): HostTask {
  forgetUpgradable();
  return startHostTask(title, `${script} 2>&1`, 2 * 60 * 60_000);
}

export async function searchPackages(q: string | null): Promise<PackageInfo[]> {
  const term = (q ?? '').trim();
  if (!/^[A-Za-z0-9+._-]{2,64}$/.test(term)) throw bad('INVALID_INPUT', 'Search for 2–64 letters, digits or + . _ -');
  return (await driver()).search(term);
}

export async function installedPackages(): Promise<{ name: string; version: string }[]> {
  return (await (await driver()).installed()).sort((a, b) => a.name.localeCompare(b.name));
}

export const upgradablePackages = (): Promise<UpgradablePackage[]> => upgradableCached();

export async function installPackagesTask(b: Record<string, unknown>): Promise<HostTask> {
  const n = names(b.names);
  return task(`Install ${n.join(', ')}`, (await driver()).install(n));
}

/** What removing these would take with them (dependents included), without doing it. */
export async function previewRemove(b: Record<string, unknown>): Promise<{ removes: string[]; text: string }> {
  const n = names(b.names);
  const d = await driver();
  const sim: Record<string, string[]> = {
    apt: ['apt-get', '-s', '-o', 'Debug::NoLocking=1', b.purge ? 'purge' : 'remove', ...n],
    dnf: ['dnf', '-C', 'remove', '--assumeno', ...n],
    yum: ['yum', '-C', 'remove', '--assumeno', ...n],
    zypper: ['zypper', '--no-refresh', '-n', 'remove', '--dry-run', ...n],
    pacman: ['pacman', '-Rp', '--print-format', '%n', ...n],
    apk: ['apk', 'del', '--simulate', ...n],
  };
  const r = await hostCmd(sim[d.key] ?? ['true'], 120_000);
  const text = `${r.out}${r.err}`.trim();
  const removes =
    d.key === 'apt'
      ? [...text.matchAll(/^(?:Remv|Purg) (\S+)/gm)].map((m) => m[1]!)
      : d.key === 'pacman'
        ? text.split('\n').filter((l) => NAME.test(l.trim()))
        : d.key === 'apk'
          ? [...text.matchAll(/Purging (\S+?)-\d/g)].map((m) => m[1]!)
          : [...text.matchAll(/^\s+(\S+?)\s+\S+\s+\S+\s+@?\S+\s+[\d.]+ [kMG]/gm)].map((m) => m[1]!);
  return { removes: removes.length ? removes : n, text: text.slice(-20_000) };
}

export async function removePackagesTask(b: Record<string, unknown>): Promise<HostTask> {
  const n = names(b.names);
  const { removes } = await previewRemove(b);
  const hit = [...new Set([...n, ...removes])].filter((p) => PROTECTED.test(p.replace(/:\w+$/, '')));
  if (hit.length) throw new AgentError(422, 'PROTECTED', `Removing this would also remove ${hit.join(', ')}, which the server or Servix needs. Use a terminal if you really mean it.`);
  return task(`Remove ${n.join(', ')}`, (await driver()).remove(n, b.purge === true));
}

/** Upgrade the named packages, or everything. */
export async function upgradePackagesTask(b: Record<string, unknown>): Promise<HostTask> {
  if (b.names == null || (Array.isArray(b.names) && !b.names.length)) {
    forgetUpgradable();
    return startUpgrade();
  }
  const n = names(b.names);
  return task(`Upgrade ${n.join(', ')}`, (await driver()).upgrade(n));
}

export async function dryRun(): Promise<{ text: string }> {
  const r = await hostCmd(['sh', '-c', (await driver()).dryRun], 180_000);
  return { text: `${r.out}${r.err}`.trim().slice(-200_000) || 'Nothing to upgrade.' };
}

export async function changelog(name: unknown): Promise<{ text: string }> {
  const [n] = names(name);
  const d = await driver();
  if (!d.changelog) return { text: `${d.toolName} does not keep package changelogs.` };
  const r = await hostCmd(['sh', '-c', d.changelog(n!)], 120_000);
  return { text: `${r.out}${r.err}`.trim() || 'No changelog.' };
}

/** APT Cache & Cleanup buttons. */
export async function cleanup(what: unknown): Promise<HostTask> {
  const d = await driver();
  if (what === 'cache') return task('Clear package cache', d.cleanCache);
  if (what === 'old' && d.old.clean) return task(`Remove ${d.old.label.toLowerCase()}`, d.old.clean);
  if (what === 'unused' && d.unused.clean) return task('Remove unused dependencies', d.unused.clean);
  throw bad('UNSUPPORTED', `${d.toolName} cannot do that here`);
}
