// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutoUpdates, HostTask, PackageRepo, RepoKey } from '@servix/types';
import { AgentError, bad } from '../../http.js';
import { hostPackageManager, installPackages } from '../install-package.js';
import { startHostTask } from '../tasks.js';
import { autoUpdates, setAutoUpdates } from './auto/index.js';
import { addRepoKey, removeRepoKey, repoKeys } from './keys.js';
import { repoBackend, type RepoBackend, type RepoInput } from './repos/index.js';

async function backend(): Promise<RepoBackend> {
  const b = repoBackend(await hostPackageManager());
  if (!b) throw new AgentError(422, 'UNSUPPORTED', 'Repositories for this package manager are not managed here');
  return b;
}

const words = (v: unknown, what: string, re: RegExp) => {
  const list = (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : []).map((x) => String(x).trim()).filter(Boolean);
  if (list.length > 20 || list.some((w) => !re.test(w))) throw bad('INVALID_INPUT', `${what}: letters, digits and . _ - / only`);
  return list;
};

function input(b: Record<string, unknown>): RepoInput {
  const url = typeof b.url === 'string' ? b.url.trim() : '';
  if (!/^(https?|ftp|file|cdrom|mirror\+https?):\/\/?[^\s"'`;$<>]+$|^\/[^\s"'`;$<>]+$/.test(url)) throw bad('INVALID_INPUT', 'URL: http(s)://, ftp://, file:// or an absolute path');
  const key = typeof b.key === 'string' && b.key.trim() ? b.key.trim() : undefined;
  if (key && !/^(\/[\w./@+-]+|https?:\/\/[^\s"'`;$<>]+)$/.test(key)) throw bad('INVALID_INPUT', 'Key: a key file path or an https URL');
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) : undefined;
  if (name && /[\n\r[\]=]/.test(name)) throw bad('INVALID_INPUT', 'Name: one line without [ ] =');
  return { url, key, name, type: b.type === 'deb-src' ? 'deb-src' : 'deb', suites: b.suites == null ? undefined : words(b.suites, 'Suites', /^[\w./-]+$/), components: b.components == null ? undefined : words(b.components, 'Components', /^[\w./-]+$/) };
}

const id = (v: unknown) => {
  if (typeof v !== 'string' || !/^\/etc\/[\w./-]+#[\w.@-]+$/.test(v)) throw bad('INVALID_INPUT', 'Invalid repository id');
  return v;
};

export const listRepos = async (): Promise<PackageRepo[]> => (await backend()).list();
export const addRepo = async (b: Record<string, unknown>) => ((await (await backend()).add(input(b))), { ok: true as const });
export const updateRepo = async (b: Record<string, unknown>) => ((await (await backend()).update(id(b.id), input(b))), { ok: true as const });
export const setRepoEnabled = async (b: Record<string, unknown>) => ((await (await backend()).setEnabled(id(b.id), b.enabled === true)), { ok: true as const });
export const deleteRepo = async (b: Record<string, unknown>) => ((await (await backend()).remove(id(b.id))), { ok: true as const });

/** Ubuntu PPA via add-apt-repository (adds the key and refreshes the index). */
export async function addPpa(b: Record<string, unknown>): Promise<HostTask> {
  const ppa = typeof b.ppa === 'string' ? b.ppa.trim().replace(/^ppa:/, '') : '';
  if (!/^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(ppa)) throw bad('INVALID_INPUT', 'PPA: owner/name, e.g. ppa:deadsnakes/ppa');
  if ((await hostPackageManager()) !== 'apt') throw bad('UNSUPPORTED', 'PPAs are for Ubuntu (apt) only');
  return startHostTask(`Add ppa:${ppa}`, `command -v add-apt-repository >/dev/null || { echo "add-apt-repository is missing: install software-properties-common"; exit 1; }; add-apt-repository -y 'ppa:${ppa}' 2>&1`, 10 * 60_000);
}

export const listKeys = async (): Promise<RepoKey[]> => repoKeys(await hostPackageManager());
export const addKey = async (b: Record<string, unknown>) => addRepoKey(await hostPackageManager(), b);
export const deleteKey = async (b: Record<string, unknown>) => removeRepoKey(await hostPackageManager(), b.id);

export const getAutoUpdates = async (): Promise<AutoUpdates | null> => autoUpdates(await hostPackageManager());
export const saveAutoUpdates = async (b: Record<string, unknown>) => setAutoUpdates(await hostPackageManager(), b);

/** Install the host's updater (unattended-upgrades, dnf-automatic, a cron daemon). */
export async function installUpdater(): Promise<HostTask> {
  const a = await getAutoUpdates();
  if (!a?.package) throw bad('UNSUPPORTED', 'Nothing to install for automatic updates here');
  return installPackages(`Install ${a.package}`, { default: [a.package] });
}
