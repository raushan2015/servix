// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, PackageManagerKey } from '@servix/types';
import { hostCmd } from '../host-cmd.js';
import { AgentError } from '../http.js';
import { packageManager } from '../runtime/package-managers/index.js';
import { startHostTask } from './tasks.js';

/** Package manager on the host, by the first binary present. */
export async function hostPackageManager(): Promise<PackageManagerKey | null> {
  const r = await hostCmd(['sh', '-c', 'for c in apt-get dnf microdnf yum zypper pacman apk xbps-install emerge slackpkg; do command -v $c >/dev/null 2>&1 && { echo $c; exit 0; }; done; exit 1']);
  const map: Record<string, PackageManagerKey> = { 'apt-get': 'apt', dnf: 'dnf', microdnf: 'microdnf', yum: 'yum', zypper: 'zypper', pacman: 'pacman', apk: 'apk', 'xbps-install': 'xbps', emerge: 'emerge', slackpkg: 'slackpkg' };
  return map[r.out.trim()] ?? null;
}

/**
 * Install packages in the background (the page follows the task's log).
 * `names` maps a package manager to its package names; `default` covers the rest.
 */
export async function installPackages(title: string, names: Partial<Record<PackageManagerKey, string[]>> & { default: string[] }, after = ''): Promise<HostTask> {
  const key = await hostPackageManager();
  const pm = packageManager(key);
  if (!pm) throw new AgentError(422, 'NO_PACKAGE_MANAGER', 'No supported package manager was found on this server — install it with your system tools.');
  const pkgs = names[pm.key] ?? names.default;
  const script = `set -e; ${pm.refresh ? `${pm.refresh}; ` : ''}${pm.install(pkgs)}${after ? `; ${after}` : ''}`;
  return startHostTask(title, script, 30 * 60_000);
}
