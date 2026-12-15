// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey } from '@servix/types';
import { apkRepos } from './apk.js';
import { aptRepos } from './apt.js';
import { pacmanRepos } from './pacman.js';
import { rpmRepos } from './rpm.js';
import type { RepoBackend } from './types.js';

export type { RepoBackend, RepoInput } from './types.js';

/** Repository configuration for the host's package manager. */
export function repoBackend(pm: PackageManagerKey | null): RepoBackend | null {
  if (pm === 'apt') return aptRepos;
  if (pm === 'dnf') return rpmRepos('/etc/yum.repos.d', false, ['dnf', '-q', '-C', 'repolist', '--all']);
  if (pm === 'yum') return rpmRepos('/etc/yum.repos.d', false, ['yum', '-q', '-C', 'repolist', 'all']);
  if (pm === 'zypper') return rpmRepos('/etc/zypp/repos.d', true, ['zypper', '-q', '--no-refresh', 'lr']);
  if (pm === 'pacman') return pacmanRepos;
  if (pm === 'apk') return apkRepos;
  return null;
}
