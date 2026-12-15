// Author: RAUSHAN KUMAR CHAUDHARY
import type { LoginPolicy } from './server-accounts.js';
import type { NetPending } from './server-network.js';
import type { SshConfig } from './server-remote-access.js';
import type { PackageManagerKey } from './runtime.js';

/** My Server › Settings › Security: firewall, Fail2ban jails, AppArmor/SELinux, audit and security updates. */

export type FirewallBackend = 'ufw' | 'firewalld' | 'nftables' | 'iptables';

export interface FirewallRule {
  /** Position / id the backend uses to delete it ("3", or a firewalld rule text). */
  id: string;
  action: 'allow' | 'deny' | 'reject' | 'limit';
  direction: 'in' | 'out';
  protocol: 'tcp' | 'udp' | 'any';
  /** "22", "8000:8100", "http"; null = any. */
  port: string | null;
  /** Well-known name for the port ("SSH"). */
  service: string | null;
  /** Source address/range; null = anywhere. */
  source: string | null;
  description: string;
  v6: boolean;
}

export interface FirewallStatus {
  /** Tool that manages the rules; nftables/iptables = read-only listing. */
  backend: FirewallBackend | null;
  installed: boolean;
  active: boolean;
  /** Rules can be changed here (ufw, firewalld). */
  manageable: boolean;
  defaultIncoming: string | null;
  defaultOutgoing: string | null;
  rules: FirewallRule[];
  /** Raw rules for backends Servix only lists (nftables, iptables). */
  raw: string | null;
  /** Docker publishes ports around ufw/firewalld. */
  dockerBypass: boolean;
  packageManager: PackageManagerKey | null;
}

export interface Fail2banJail {
  name: string;
  enabled: boolean;
  /** Currently banned. */
  banned: number;
  totalBanned: number;
  failed: number;
  maxRetry: number | null;
  banTimeMin: number | null;
  findTimeMin: number | null;
}

export interface BannedIp {
  ip: string;
  jail: string;
  bannedAt: string | null;
  expiresAt: string | null;
}

export interface Fail2banOverview {
  installed: boolean;
  running: boolean;
  jails: Fail2banJail[];
  /** Jails the configuration defines that are not enabled (can be switched on). */
  available: string[];
  banned: BannedIp[];
  defaults: { banTimeMin: number | null; findTimeMin: number | null; maxRetry: number | null; ignoreIp: string[] };
  packageManager: PackageManagerKey | null;
}

export interface MacProfile {
  name: string;
  mode: 'enforce' | 'complain' | 'kill' | 'unconfined' | 'disabled';
  /** Binary or purpose ("/usr/sbin/smbd"). */
  description: string;
  /** Profile file (for mode changes); null when only loaded in the kernel. */
  file: string | null;
}

/** Mandatory access control: AppArmor (Debian/Ubuntu/SUSE) or SELinux (RHEL/Fedora). */
export interface MacStatus {
  kind: 'apparmor' | 'selinux' | null;
  enabled: boolean;
  /** AppArmor: all loaded profiles enforcing. SELinux: "enforcing" | "permissive" | "disabled". */
  mode: string | null;
  profiles: MacProfile[];
  /** aa-enforce / aa-complain available (apparmor-utils). */
  tools: boolean;
  /** SELinux policy name ("targeted"). */
  policy: string | null;
}

export interface OpenPort {
  protocol: 'tcp' | 'udp';
  address: string;
  port: number;
  process: string | null;
  /** Listens on all addresses (reachable from the network), not only loopback. */
  public: boolean;
}

export interface SecurityCheck {
  id: 'firewall' | 'fail2ban' | 'mac' | 'ssh' | 'root' | 'password' | 'ports' | 'updates';
  label: string;
  status: 'good' | 'warn' | 'bad';
  value: string;
  detail: string;
}

export interface AuditLogLine {
  at: string | null;
  message: string;
}

export interface SecurityOverview {
  firewall: FirewallStatus;
  fail2ban: Fail2banOverview;
  mac: MacStatus;
  ports: OpenPort[];
  checks: SecurityCheck[];
  securityUpdates: { count: number | null; lastUpdate: string | null; packageManager: string | null };
  failed24h: number | null;
  /** Fail2ban bans in the last 24 h and since midnight. */
  bans: { day: number; today: number };
  /** SSH login settings and the account policy (Login Security). */
  ssh: SshConfig | null;
  policy: LoginPolicy;
  /** Network/firewall change waiting to be confirmed. */
  pending: NetPending | null;
}
