// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';

/**
 * Which of these package names the server's package sources really carry.
 * The catalog's names are right for a distribution family, but what a server
 * can install depends on its release and enabled repositories (ZFS on Fedora,
 * EPEL packages on RHEL…), so the package manager is asked. `$@` = the names;
 * each script prints the names it knows, one per line.
 */
const QUERY: Partial<Record<PackageManagerKey, string>> = {
  apt: `apt-cache policy "$@" 2>/dev/null | awk '/^[^ ].*:$/ { sub(/:$/, ""); n = $0 } /Candidate:/ && $2 != "(none)" { print n }'`,
  dnf: `dnf -q repoquery --qf '%{name}\\n' "$@" 2>/dev/null`,
  yum: `yum -q repoquery --qf '%{name}\\n' "$@" 2>/dev/null`,
  microdnf: `microdnf repoquery "$@" 2>/dev/null | sed 's/-[0-9][^-]*-[^-]*$//'`,
  zypper: `zypper --non-interactive --quiet search --match-exact "$@" 2>/dev/null | awk -F'|' 'NR > 2 { gsub(/ /, "", $2); print $2 }'`,
  pacman: `for p in "$@"; do pacman -Si "$p" >/dev/null 2>&1 && echo "$p"; done`,
  apk: `for p in "$@"; do apk search -x "$p" 2>/dev/null | grep -q . && echo "$p"; done`,
  xbps: `for p in "$@"; do xbps-query -R "$p" >/dev/null 2>&1 && echo "$p"; done`,
};

const TTL = 10 * 60_000;
let cache: { key: string; at: number; names: Set<string> | null } | null = null;

/** The carried names, or null when this package manager cannot be asked (then everything is offered). */
export async function carriedPackages(pm: PackageManagerKey, names: string[]): Promise<Set<string> | null> {
  const query = QUERY[pm];
  if (!query) return null;
  const key = `${pm}:${names.join(',')}`;
  if (cache && cache.key === key && Date.now() - cache.at < TTL) return cache.names;
  const r = await hostCmd(['sh', '-c', query, 'sh', ...names], 90_000);
  const found = new Set(r.out.split('\n').map((l) => l.trim()).filter(Boolean));
  // No answer at all (no package lists downloaded yet, no network) says nothing about any single package.
  const result = found.size ? found : null;
  cache = { key, at: Date.now(), names: result };
  return result;
}

/** After an install or a repository change the answer may differ. */
export const forgetCarriedPackages = () => (cache = null);
