// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey } from './runtime.js';

/** My Server › Settings › Remote Access: the SSH server, keys, sessions, SFTP, IP rules and Fail2ban. */

export interface SshServiceStatus {
  installed: boolean;
  running: boolean;
  /** Starts at boot. null = can't tell (no service manager). */
  enabled: boolean | null;
  /** "OpenSSH 9.6p1 (Ubuntu)" */
  version: string | null;
  /** Service name: ssh (Debian/Ubuntu), sshd (most others). */
  unit: string | null;
  /** Listening socket owned by systemd (ssh.socket, Ubuntu 22.10+). */
  socketActivated: boolean;
  packageManager: PackageManagerKey | null;
  configPath: string;
  /** A copy from before Servix's first change (or the distro default) exists for "Reset to Default". */
  hasDefault: boolean;
}

export type PermitRootLogin = 'yes' | 'no' | 'prohibit-password' | 'forced-commands-only';

/** The daemon's effective settings (`sshd -T`). */
export interface SshConfig {
  ports: number[];
  listenAddresses: string[];
  passwordAuthentication: boolean;
  pubkeyAuthentication: boolean;
  permitRootLogin: PermitRootLogin;
  permitEmptyPasswords: boolean;
  /** KbdInteractiveAuthentication (ChallengeResponseAuthentication on old releases). */
  challengeResponse: boolean;
  /** null = this sshd is built without PAM. */
  usePam: boolean | null;
  maxAuthTries: number;
  maxSessions: number;
  allowUsers: string[];
  denyUsers: string[];
  allowGroups: string[];
  denyGroups: string[];
  authorizedKeysFile: string;
}

export interface SshAuthorizedKey {
  user: string;
  /** "ssh-ed25519" */
  type: string;
  /** "ED25519", "RSA 4096", "ECDSA 256" */
  label: string;
  /** "SHA256:…" (as ssh-keygen -l prints it) */
  fingerprint: string;
  comment: string;
  /** authorized_keys options (from="…", command="…"). */
  options: string | null;
  /** Last change of the user's authorized_keys file. */
  addedAt: string | null;
}

export interface SshSession {
  /** The session's privileged sshd process (terminating it ends the session). */
  pid: number;
  user: string;
  ip: string | null;
  port: number | null;
  tty: string | null;
  kind: 'shell' | 'sftp' | 'command';
  startedAt: string;
  /** Seconds since the terminal was last used; null for sessions without one. */
  idleSec: number | null;
}

export type SshAccess = 'enabled' | 'disabled' | 'sftp';

export interface SshUser {
  name: string;
  uid: number;
  groups: string[];
  shell: string;
  home: string;
  access: SshAccess;
  /** Why access is what it is ("DenyUsers", "No login shell"…). */
  reason: string | null;
  keys: number;
}

export interface SftpSettings {
  /** The sftp subsystem is on. */
  enabled: boolean;
  subsystem: string | null;
  /** Members of this group are limited to SFTP. */
  group: string;
  /** "/srv/sftp/%u"; null = no chroot. */
  chrootDirectory: string | null;
  allowWrite: boolean;
  maxSessions: number | null;
  users: string[];
}

export interface SshIpRule {
  /** Address or CIDR range. */
  address: string;
  description: string;
}

export interface Fail2banStatus {
  installed: boolean;
  running: boolean;
  /** The sshd jail is on. */
  jailEnabled: boolean;
  maxRetry: number | null;
  /** Minutes. */
  banTime: number | null;
  findTime: number | null;
  banned: string[];
  totalBanned: number | null;
  packageManager: PackageManagerKey | null;
}

export interface SshConnectionInfo {
  hostname: string;
  fqdn: string;
  ip: string | null;
  port: number;
  /** A user who can log in over SSH, for the example commands. */
  user: string | null;
}

export interface RemoteAccessOverview {
  status: SshServiceStatus;
  /** null when sshd is missing or its config can't be read. */
  config: SshConfig | null;
  keys: SshAuthorizedKey[];
  sessions: SshSession[];
  users: SshUser[];
  sftp: SftpSettings;
  allowed: SshIpRule[];
  blocked: SshIpRule[];
  /** Failed SSH logins in the last 24 hours (null = no log to read). */
  failed24h: number | null;
  fail2ban: Fail2banStatus;
  connection: SshConnectionInfo;
}
