// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * The AI agents on the server: the vendors' command-line programs (Claude Code, Codex, Antigravity…) that
 * Servix installs, keeps up to date and signs in — and what it found out about the server to do so.
 */

export type OsFamily = 'debian' | 'rhel' | 'suse' | 'arch' | 'alpine' | 'slackware' | 'unraid' | 'gentoo' | 'void' | 'nixos' | 'truenas' | 'linux';

export type PackageManagerKey = 'apt' | 'dnf' | 'microdnf' | 'yum' | 'zypper' | 'pacman' | 'apk' | 'slackpkg' | 'emerge' | 'xbps' | 'nix';

/** What the installer found on the server — detected, never configured. */
export interface RuntimeDetection {
  target: 'host';
  os: { id: string; idLike: string; name: string; version: string; family: OsFamily };
  arch: string;
  libc: 'glibc' | 'musl' | 'unknown';
  packageManager: PackageManagerKey | null;
  /** Root filesystem is rebuilt at boot or read-only (Unraid, TrueNAS, NixOS): tools go to a persistent prefix only. */
  immutableRoot: boolean;
  isRoot: boolean;
  /** Where Servix keeps Node.js and npm-installed CLIs. */
  toolsDir: string;
  /** Commands present on PATH (curl, git, node, …) and Node's version. */
  commands: Record<string, boolean>;
  nodeVersion: string | null;
}

/** One usage limit window reported by an AI agent CLI (e.g. 5-hour rolling window or 7-day weekly limit). */
export interface RuntimeToolLimit {
  /** Model-pool label when one agent tracks separate pools (e.g. "Gemini Models"); null when there is a single pool. */
  group: string | null;
  /** Time window of this limit. */
  window: '5h' | 'weekly' | 'other';
  /** Short window label when `window` is `'other'` (e.g. "30-day"), or human fallback. */
  label: string;
  /** Percentage of the limit currently available (0–100, higher means more remaining). */
  availablePct: number;
  /** ISO-8601 timestamp when this window resets, or null when unused / unknown. */
  resetsAt: string | null;
}

/** An agent CLI as the server answers for it. */
export interface RuntimeToolStatus {
  key: string;
  name: string;
  installed: boolean;
  /** Its command is there but does not start: Update installs it again. */
  broken: boolean;
  version: string | null;
  /** The newest release its maker announces; null when that is not known. */
  latest: string | null;
  updateAvailable: boolean;
  /** null = unknown (tool has no way to ask without using quota). For a tool that is a server of its own: whether it is running. */
  signedIn: boolean | null;
  account: string | null;
  /** Live usage limit windows reported by the CLI (5-hour, weekly, etc.) when signed in; empty when unavailable. */
  limits: RuntimeToolLimit[];
}

/** One AI agent on the AI Agents page: what it is, whose plan it uses, and how it stands on this server. */
export interface AiAgentTool extends RuntimeToolStatus {
  vendor: string;
  homepage: string;
  docs: string;
  /** It is a server of its own that other devices connect to (Orca), not an agent a person signs in to: "signed in" then reads "running". */
  server: boolean;
  /** The plans its sign-in accepts ("Claude Pro", "ChatGPT Plus"…). */
  plans: string[];
  /** How using it is paid for, in a sentence. */
  billing: string;
  /** What its maker says about using the plan through its CLI. */
  policy: { status: 'allowed' | 'allowed-with-conditions' | 'verify'; summary: string; source: string } | null;
}

export interface AiAgentsOverview {
  server: RuntimeDetection;
  tools: AiAgentTool[];
  /** When the tools were last asked. */
  checkedAt: string;
}

export interface RuntimeInstallStep {
  title: string;
  state: 'pending' | 'running' | 'done' | 'failed' | 'skipped';
  detail: string | null;
}

/** An install or an update under way, with its steps and the end of its output. */
export interface RuntimeTask {
  id: string;
  kind: 'install';
  /** Organization the task belongs to — tasks are listed per organization only. */
  orgId: string;
  title: string;
  state: 'running' | 'done' | 'failed';
  steps: RuntimeInstallStep[];
  /** Last lines of combined output. */
  log: string;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
}

/** Providers configurable natively in Servix for the managed Hermes Agent runtime. */
export type HermesProviderId =
  | 'openrouter'
  | 'anthropic'
  | 'openai-api'
  | 'gemini'
  | 'deepseek'
  | 'nvidia'
  | 'xai'
  | 'zai'
  | 'kimi-coding'
  | 'minimax'
  | 'huggingface'
  | 'ai-gateway'
  | 'lmstudio'
  | 'custom';

export interface HermesConfiguredProvider {
  provider: string;
  name: string;
  credentialCount: number;
  /** Non-secret display labels (e.g. "api-key-1", "Local endpoint"); never credentials. */
  labels: string[];
  authType: string;
  active: boolean;
}

export interface HermesConfigOverview {
  installed: boolean;
  broken: boolean;
  version: string | null;
  commit: string | null;
  channel: 'stable';
  runAsUser: string | null;
  hermesHome: string;
  activeProvider: string | null;
  defaultModel: string | null;
  baseUrl: string | null;
  configuredProviders: HermesConfiguredProvider[];
  backupsCount: number;
  activeSessionsCount: number;
  gatewayRunning?: boolean;
  connectedPlatformsCount?: number;
}

export type HermesGatewayBackend = 'systemd' | 'openrc' | 'process' | 'none';

export interface HermesGatewayInfo {
  running: boolean;
  pid: number | null;
  state: string | null;
  serviceInstalled: boolean;
  serviceBackend: HermesGatewayBackend;
  uptimeSeconds: number | null;
  startedAt: string | null;
  updatedAt: string | null;
  exitReason: string | null;
  logTail: string[];
}

export interface HermesPlatformEnvField {
  key: string;
  prompt: string;
  description: string;
  help: string;
  url: string | null;
  required: boolean;
  isSet: boolean;
  /** Masked preview of a configured secret; never raw credentials. */
  redactedValue: string | null;
  /** Plain value only for non-secret allowlist / config list keys (`isList`). */
  value: string | null;
  isPassword: boolean;
  isList: boolean;
  advanced: boolean;
}

export type HermesPlatformState =
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'fatal'
  | 'disabled'
  | 'not_configured'
  | 'gateway_stopped'
  | 'pending_restart'
  | 'startup_failed'
  | string;

export interface HermesPlatformInfo {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  enabled: boolean;
  configured: boolean;
  state: HermesPlatformState;
  errorCode: string | null;
  errorMessage: string | null;
  updatedAt: string | null;
  homeChannel: Record<string, unknown> | null;
  envVars: HermesPlatformEnvField[];
  whatsappSetup?: {
    mode: '' | 'bot' | 'self-chat';
    allowedUsersSet: boolean;
    homeChannelSet: boolean;
  };
}

export interface HermesAvailableCatalogPlatform {
  name: string;
  label: string;
  description: string;
  category?: string;
}

export interface HermesPairingPending {
  platform: string;
  requestId?: string;
  userId: string;
  code: string;
  senderName?: string;
  createdAt: string;
}

export interface HermesPairingApproved {
  platform: string;
  userId: string;
  senderName?: string;
  approvedAt?: string;
}

export interface HermesMessagingOverview {
  installed: boolean;
  broken: boolean;
  gateway: HermesGatewayInfo;
  platforms: HermesPlatformInfo[];
  availableCatalog: HermesAvailableCatalogPlatform[];
  pendingPairings: HermesPairingPending[];
  approvedPairings: HermesPairingApproved[];
}

export interface HermesMessagingActionResult {
  ok: boolean;
  message: string;
  state?: string;
  authPosture?: 'open' | 'allowlist' | 'pairing' | 'deny_all';
  overview?: HermesMessagingOverview;
}

export interface HermesWhatsAppOnboardingStatus {
  pairingId: string;
  status: 'starting' | 'installing' | 'waiting' | 'connected' | 'error' | 'expired' | 'cancelled';
  qrPayload: string | null;
  qrSvg: string | null;
  expiresAt: string;
  mode: 'bot' | 'self-chat';
  allowedUsers: string;
  accountId: string | null;
  accountName: string | null;
  accountPhone: string | null;
  error: string | null;
}
