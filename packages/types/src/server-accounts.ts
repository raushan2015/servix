// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Users & Groups: local accounts, groups, sudo and login policy. */

export interface HostUser {
  name: string;
  uid: number;
  gid: number;
  /** GECOS full name. */
  fullName: string;
  home: string;
  shell: string;
  primaryGroup: string | null;
  /** Supplementary groups. */
  groups: string[];
  /** uid 0 or below UID_MIN (daemons), or above 60000 (nobody). */
  system: boolean;
  /** Has a login shell and an unlocked password or keys: can log in. */
  loginShell: boolean;
  /** Account disabled: expired (usermod -e / Disable User). */
  locked: boolean;
  /** No usable password (locked "!…", "*" or empty): key-only or no login. */
  noPassword: boolean;
  /** Password change forced at next login. */
  mustChange: boolean;
  sudo: boolean;
  lastLogin: string | null;
  /** From where ("192.168.1.50", "tty1"). */
  lastLoginFrom: string | null;
  /** Home folder birth time, when the filesystem records it. */
  createdAt: string | null;
  passwordChangedAt: string | null;
  /** Days a password is valid (chage -M); null = never expires. */
  passwordMaxDays: number | null;
}

export interface HostGroup {
  name: string;
  gid: number;
  /** Explicit members plus users whose primary group this is. */
  members: string[];
  system: boolean;
  /** Well-known meaning ("Users with sudo privileges"), else whose primary group it is. */
  description: string;
  /** Grants sudo through sudoers (%sudo, %wheel…). */
  sudo: boolean;
}

export interface LoginSession {
  user: string;
  /** "pts/0", "tty1", ":0" */
  line: string;
  from: string | null;
  kind: 'ssh' | 'console' | 'graphical' | 'other';
  since: string | null;
}

export interface SudoSettings {
  installed: boolean;
  /** Groups whose members may use sudo (from sudoers). */
  groups: string[];
  /** Members of those groups must type their password. */
  requirePassword: boolean;
  /** Minutes sudo remembers a password (timestamp_timeout), default 15. */
  timeoutMinutes: number;
  /** Where sudo logs (Defaults logfile), else the system log. */
  logFile: string | null;
  sudoersPath: string;
}

export interface LoginPolicy {
  /** Minimum password length (pam_pwquality minlen / login.defs PASS_MIN_LEN). */
  minLength: number | null;
  /** New passwords must mix character classes (pwquality minclass ≥ 3). */
  complexity: boolean;
  /** pam_pwquality / pam_cracklib is loaded, so length and complexity are enforced. */
  qualityEnforced: boolean;
  /** Days before a password expires (login.defs PASS_MAX_DAYS; null = never). */
  maxDays: number | null;
  /** Failed attempts before lockout (faillock deny; null = off). */
  lockoutAttempts: number | null;
  lockoutMinutes: number | null;
  /** pam_faillock is loaded, so lockout is enforced. */
  lockoutEnforced: boolean;
  /** pam_unix nullok: accounts with an empty password may log in. */
  allowEmpty: boolean;
  /** sshd PrintLastLog. */
  showLastLogin: boolean | null;
}

export interface AccountsOverview {
  users: HostUser[];
  groups: HostGroup[];
  sessions: LoginSession[];
  sudo: SudoSettings;
  policy: LoginPolicy;
  /** Login shells listed in /etc/shells. */
  shells: string[];
  /** Tools available: shadow-utils (useradd…) or BusyBox (adduser…). */
  tools: 'shadow' | 'busybox' | null;
}
