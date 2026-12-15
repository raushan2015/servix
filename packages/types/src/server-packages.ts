// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey } from './runtime.js';
import type { SystemUpdates } from './server-system.js';

/** My Server › Settings › Packages & Updates: any distro's package manager. */

export interface PackageOp {
  action: 'install' | 'upgrade' | 'remove' | 'purge' | 'downgrade' | 'reinstall';
  package: string;
  version: string | null;
  /** The transaction finished without errors (history logs only record finished ones). */
  ok: boolean;
  at: string;
}

export interface UpdateBreakdown {
  security: number | null;
  regular: number | null;
  kernel: number | null;
}

export interface UpgradablePackage {
  name: string;
  from: string | null;
  to: string;
  security: boolean;
  kernel: boolean;
}

export interface PackageInfo {
  name: string;
  version: string;
  summary: string;
  installed: boolean;
  /** Installed version when an upgrade is available. */
  installedVersion?: string | null;
}

export type RepoKind = 'official' | 'security' | 'ppa' | 'custom';

export interface PackageRepo {
  /** "<file>#<index>": stanza, line or section in that file. */
  id: string;
  file: string;
  /** apt: "deb" / "deb-src"; rpm: repo id; pacman: section; apk: "apk". */
  type: string;
  kind: RepoKind;
  name: string | null;
  url: string;
  /** apt suites ("noble noble-updates"). */
  suites: string[];
  components: string[];
  enabled: boolean;
  /** Key file or "inline" (apt Signed-By block), gpgkey URL (rpm). */
  key: string | null;
  /** Shipped by the distro: can be switched off, not deleted. */
  system: boolean;
}

export interface RepoKey {
  id: string;
  /** File or keyring entry. */
  source: string;
  uids: string[];
  fingerprint: string | null;
  created: string | null;
  expires: string | null;
  /** Can be deleted here (not a distro keyring). */
  removable: boolean;
}

export interface AutoUpdates {
  tool: 'unattended-upgrades' | 'dnf-automatic' | 'cron' | null;
  installed: boolean;
  /** Package that provides the tool when it is missing. */
  package: string | null;
  enabled: boolean;
  security: boolean;
  regular: boolean;
  kernel: boolean;
  removeUnused: boolean;
  download: boolean;
  schedule: 'daily' | 'weekly';
  /** "03:00" local time. */
  time: string;
  onBattery: 'run' | 'skip';
  notify: boolean;
  /** Options this host's tool can honour. */
  supports: { security: boolean; regular: boolean; kernel: boolean; removeUnused: boolean; download: boolean; time: boolean; onBattery: boolean; notify: boolean };
}

export interface PackageCache {
  /** Downloaded package files. */
  cacheBytes: number | null;
  /** Leftovers: apt removed-but-configured packages, old kernels (dnf), old cached versions (pacman). */
  oldCount: number | null;
  oldBytes: number | null;
  oldLabel: string;
  /** Dependencies nothing needs any more. */
  unused: number | null;
}

export interface PackagesOverview {
  packageManager: PackageManagerKey | null;
  /** Can be managed here (apt, dnf, yum, zypper, pacman, apk). */
  supported: boolean;
  /** "APT 2.8.3". */
  toolName: string | null;
  toolVersion: string | null;
  os: { name: string; version: string | null; pretty: string };
  updates: SystemUpdates & UpdateBreakdown;
  installed: number | null;
  /** Removed packages whose configuration stays (apt "rc"). */
  residual: number | null;
  lastUpgrade: string | null;
  disk: { freeBytes: number; totalBytes: number; mount: string } | null;
  repos: PackageRepo[];
  history: PackageOp[];
  cache: PackageCache;
  /** Popular packages: installed version or null. */
  popular: Record<string, string | null>;
  /** add-apt-repository is available (PPAs). */
  ppa: boolean;
}
