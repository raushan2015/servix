// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › System: identity, time, locale, environment, system files and updates. */

export interface SystemUpdates {
  packageManager: string | null;
  /** null = could not be counted (no supported package manager). */
  available: number | null;
  security: number | null;
  /** When the package index was last refreshed. */
  checkedAt: string | null;
  /** Some repositories could not be refreshed (the rest were); their error lines. */
  warning?: string | null;
}

export interface SystemInfo {
  hostname: string;
  domain: string | null;
  fqdn: string;
  /** "Ubuntu" */
  distribution: string;
  /** "Ubuntu 26.04.1 LTS" */
  osName: string;
  /** "26.04.1 LTS (Noble Numbat)" */
  osVersion: string;
  osFamily: string;
  kernel: string;
  arch: string;
  uptimeSeconds: number;
  bootedAt: string;
  /** DMI product UUID, else /etc/machine-id. */
  machineId: string | null;
  bootMode: 'uefi' | 'bios';
  secureBoot: boolean | null;
  installedAt: string | null;
  systemType: 'Physical Machine' | 'Virtual Machine' | 'Container';
  /** "KVM", "Docker"… null = not detected. */
  virtualization: string | null;
  updates: SystemUpdates;
  /** Unraid keeps identity in /boot/config/ident.cfg (the rest of / is rebuilt at boot). */
  unraid: boolean;
  /** systemd is PID 1. */
  systemd: boolean;
  /** "Show hostname in terminal prompt". */
  promptHostname: boolean;
}

export type NtpService = 'systemd-timesyncd' | 'chrony' | 'ntpd' | 'openntpd' | null;

export interface NtpServer {
  address: string;
  enabled: boolean;
}

export interface TimeSettings {
  /** Host clock when read (the page keeps it ticking). */
  now: string;
  timeZone: string;
  /** "+09:00" */
  utcOffset: string;
  ntpService: NtpService;
  ntpEnabled: boolean | null;
  synchronized: boolean | null;
  servers: NtpServer[];
  /** Servers the service uses when none are configured (distro defaults). */
  defaultServers: string[];
  lastSync: string | null;
  /** Round-trip / offset of the last sync, when the service reports it. */
  lastDelayMs: number | null;
  offsetMs: number | null;
  /** Hardware clock (RTC), when readable. */
  rtc: string | null;
  configPath: string | null;
}

export interface LocaleOption {
  value: string;
  label: string;
  /** Needs generating (locale-gen / localedef) before use. */
  generate?: boolean;
}

export interface LocaleSettings {
  lang: string;
  /** LANGUAGE (preferred languages), "" when unset. */
  language: string;
  lcAll: string;
  keyboard: string | null;
  font: string | null;
  utf8: boolean;
  locales: LocaleOption[];
  languages: LocaleOption[];
  keyboards: LocaleOption[];
  fonts: LocaleOption[];
  /** File the settings live in. */
  configPath: string;
}

export interface EnvVar {
  key: string;
  value: string;
  /** Looks like a secret: value hidden. */
  masked: boolean;
}

export interface EnvironmentSettings {
  /** /etc/environment (editable). */
  file: EnvVar[];
  /** What a root login shell sees (read-only). */
  login: EnvVar[];
}

export interface ConfigFile {
  path: string;
  exists: boolean;
  content: string;
  size: number;
  modifiedAt: string | null;
  /** A pre-change copy exists (<path>.servix-bak). */
  hasBackup: boolean;
  /** From the host's own `stat` (null when the file does not exist). */
  owner: string | null;
  group: string | null;
  /** Octal, e.g. "644". */
  mode: string | null;
  /** e.g. "-rw-r--r--". */
  modeText: string | null;
}

export interface ConfigDirEntry {
  name: string;
  path: string;
  size: number;
  modifiedAt: string;
  dir: boolean;
}

/** A long command running on the host (system upgrade…). */
export interface HostTask {
  id: string;
  title: string;
  state: 'running' | 'done' | 'failed';
  log: string;
  exitCode: number | null;
  startedAt: string;
  finishedAt: string | null;
}

/** Pinned first session in Settings › Terminal, created on first attach. */
export const DEFAULT_TERMINAL_SESSION = 'servix';

/** One tmux session on the server (Settings › Terminal › Connections). */
export interface TerminalSession {
  name: string;
  windows: number;
  /** How many terminals are attached to it now. */
  attached: number;
  createdAt: string;
  activityAt: string;
}

/** GET /server/terminal/sessions — the server's own shell and its tmux sessions. */
export interface TerminalSessions {
  host: { name: string; fqdn: string };
  /** Whether tmux is installed (no sessions without it). */
  tmux: boolean;
  sessions: TerminalSession[];
}
