// Author: RAUSHAN KUMAR CHAUDHARY
/** Settings › System & Maintenance › Automation: versioned server script automations. */

export type AutomationCategory =
  | 'backup'
  | 'maintenance'
  | 'updates'
  | 'monitoring'
  | 'docker'
  | 'database'
  | 'sync'
  | 'reports'
  | 'custom';

export type AutomationLanguage = 'sh' | 'bash' | 'python3' | 'node';

export type AutomationTriggerType = 'manual' | 'cron' | 'one_time' | 'boot';

export type AutomationCatchUpPolicy = 'skip' | 'run_once' | 'catch_up';

export type AutomationOverlapPolicy = 'skip' | 'queue' | 'replace' | 'parallel';

export type AutomationRunStatus =
  | 'queued'
  | 'running'
  | 'success'
  | 'failed'
  | 'timed_out'
  | 'cancelled'
  | 'interrupted'
  | 'skipped';

export type AutomationRunTrigger = 'manual' | 'cron' | 'one_time' | 'boot' | 'recovery';

export type AutomationLifecycleState = 'draft' | 'active' | 'paused' | 'archived';

export type AutomationNotificationChannel = 'in_app' | 'email' | 'telegram' | 'monitoring';

export interface AutomationTrigger {
  type: AutomationTriggerType;
  /** 5-field cron expression or macro when type === 'cron'. */
  expression: string | null;
  /** ISO-8601 timestamp when type === 'one_time'. */
  runAt: string | null;
  /** Explicit IANA timezone, or null to inherit the host timezone. */
  timezone: string | null;
  enabled: boolean;
  catchUpPolicy: AutomationCatchUpPolicy;
  maxCatchUp: number;
}

export interface AutomationVariable {
  key: string;
  value: string;
}

export interface AutomationSecretBinding {
  envName: string;
  secretId: string;
  secretName: string;
}

export interface AutomationPolicy {
  runAs: string;
  workingDirectory: string;
  args: string[];
  variables: AutomationVariable[];
  secretBindings: AutomationSecretBinding[];
  timeoutSec: number;
  overlapPolicy: AutomationOverlapPolicy;
  maxParallel: number;
  retryCount: number;
  retryDelaySec: number;
  logRetentionCount: number;
  logRetentionDays: number;
  maxLogBytes: number;
}

export interface AutomationDraftPayload {
  name: string;
  description: string;
  category: AutomationCategory;
  tags: string[];
  language: AutomationLanguage;
  source: string;
  trigger: AutomationTrigger;
  policy: AutomationPolicy;
  note?: string;
}

export interface AutomationVersion {
  id: string;
  version: number;
  automationId: string;
  language: AutomationLanguage;
  interpreter: string;
  sourceHash: string;
  /** Present only when caller has `automation:read_logs`. */
  source?: string;
  authoredBy: string | null;
  authoredByName: string | null;
  publishedAt: string;
  note: string;
}

export interface AutomationRun {
  id: string;
  automationId: string;
  automationName?: string;
  versionId: string | null;
  versionNumber: number | null;
  sourceHash: string | null;
  trigger: AutomationRunTrigger;
  triggeredBy: string | null;
  triggeredByName: string | null;
  status: AutomationRunStatus;
  startedAt: string;
  finishedAt: string | null;
  durationSec: number | null;
  exitCode: number | null;
  signal: string | null;
  interpreter: string | null;
  runAs: string | null;
  pid: number | null;
  reason: string | null;
  truncated: boolean;
  logBytes: number;
}

export interface AutomationSummary {
  id: string;
  name: string;
  description: string;
  category: AutomationCategory;
  tags: string[];
  language: AutomationLanguage;
  state: AutomationLifecycleState;
  enabled: boolean;
  privileged: boolean;
  hasDraftChanges: boolean;
  publishedVersion: number | null;
  currentVersionId: string | null;
  trigger: AutomationTrigger;
  runAs: string;
  lastRun: AutomationRun | null;
  nextRun: string | null;
  runningCount: number;
  legacyJob: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationNotificationRule {
  automationId: string;
  enabled: boolean;
  onFailure: boolean;
  onTimeout: boolean;
  onSuccess: boolean;
  onRecovery: boolean;
  consecutiveFailures: number;
  cooldownMin: number;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  channels: AutomationNotificationChannel[];
}

export interface AutomationDetail extends AutomationSummary {
  /** Present only when caller has `automation:read_logs`. */
  publishedSource: string | null;
  publishedPolicy: AutomationPolicy | null;
  /** Present only when caller has `automation:read_logs`. */
  draft: (AutomationDraftPayload & { updatedAt: string; updatedBy: string | null }) | null;
  latestVersions: AutomationVersion[];
  notificationRule: AutomationNotificationRule | null;
}

export interface AutomationsOverview {
  automations: AutomationSummary[];
  totalCount: number;
  activeCount: number;
  runs24h: number;
  success24h: number;
  failed24h: number;
  runningCount: number;
  cronRunning: boolean;
  cronDaemon: string | null;
  timeZone: string;
}

export interface AutomationLogChunk {
  runId: string;
  automationId: string;
  offset: number;
  nextOffset: number;
  totalBytes: number;
  eof: boolean;
  truncated: boolean;
  status: AutomationRunStatus;
  text: string;
}

export interface AutomationRunsPage {
  runs: AutomationRun[];
  nextCursor: string | null;
  total: number;
}

export interface AutomationPreflightCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AutomationPreflightResult {
  ok: boolean;
  checks: AutomationPreflightCheck[];
  nextRuns: string[];
}

export interface AutomationInterpreterInfo {
  language: AutomationLanguage;
  label: string;
  path: string | null;
  version: string | null;
  available: boolean;
}

export interface AutomationCapabilities {
  interpreters: AutomationInterpreterInfo[];
  shellcheckAvailable: boolean;
  cronRunning: boolean;
  cronDaemon: string | null;
  systemdAvailable: boolean;
  timeZone: string;
  defaultRunAs: string;
  allowedUsers: string[];
}

export interface SystemCronJob {
  id: string;
  name: string;
  schedule: string;
  command: string;
  source: string;
  user: string;
  enabled: boolean;
  nextRun: string | null;
}

export interface AutomationSecretMeta {
  id: string;
  name: string;
  description: string;
  scope: 'global' | 'automation';
  automationId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationTemplateVariable {
  key: string;
  label: string;
  defaultValue: string;
  description: string;
}

export interface AutomationTemplate {
  id: string;
  name: string;
  description: string;
  category: AutomationCategory;
  language: AutomationLanguage;
  privileged: boolean;
  prerequisites: string[];
  estimatedEffects: string;
  recommendedSchedule: string | null;
  defaultRunAs: string;
  source: string;
  variables: AutomationTemplateVariable[];
}

export interface AutomationRunStarted {
  runId: string;
  automationId: string;
  status: AutomationRunStatus;
  startedAt: string;
}

export interface AutomationStopResult {
  runId: string;
  automationId: string;
  status: AutomationRunStatus;
  stopped: boolean;
}

export interface AutomationImportResult {
  imported: number;
  automations: AutomationSummary[];
  warnings: string[];
}

export interface AutomationExportItem {
  name: string;
  description: string;
  category: AutomationCategory;
  tags: string[];
  language: AutomationLanguage;
  source: string;
  trigger: AutomationTrigger;
  policy: Omit<AutomationPolicy, 'secretBindings'>;
}

export interface AutomationExportBundle {
  format: 'servix-automations-v1';
  exportedAt: string;
  automations: AutomationExportItem[];
}

export interface AutomationCompletionEvent {
  seq: number;
  runId: string;
  automationId: string;
  automationName: string;
  versionId: string | null;
  trigger: AutomationRunTrigger;
  status: AutomationRunStatus;
  exitCode: number | null;
  startedAt: string;
  finishedAt: string;
  durationSec: number | null;
  reason: string | null;
}

export interface AutomationMigrationResult {
  migrated: number;
  skipped: number;
  backupPath: string | null;
  activeCronCount: number;
}
