// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Scheduled Jobs: cron jobs on the host. */

export type JobCategory = 'backup' | 'maintenance' | 'updates' | 'monitoring' | 'docker' | 'database' | 'sync' | 'reports' | 'custom' | 'system';

export interface JobRun {
  /** "<start epoch>-<pid>" */
  id: string;
  jobId: string;
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  status: 'running' | 'success' | 'failed';
  durationSec: number | null;
  trigger: 'cron' | 'manual';
}

export interface ScheduledJob {
  id: string;
  name: string;
  description: string;
  command: string;
  /** Cron expression (5 fields or @macro). */
  schedule: string;
  category: JobCategory;
  enabled: boolean;
  /** Created in Servix (editable, run history recorded); false = found in the system's crontabs (read-only). */
  managed: boolean;
  /** Where the job is defined: "Servix", "/etc/crontab", "crontab (root)"… */
  source: string;
  /** Account it runs as. */
  user: string;
  lastRun: JobRun | null;
  nextRun: string | null;
  createdAt: string | null;
}

export interface JobsOverview {
  jobs: ScheduledJob[];
  success24h: number;
  failed24h: number;
  executions7d: number;
  /** Runs per day, oldest first (7 buckets ending today). */
  daily7d: number[];
  /** A cron daemon is running on the host. */
  cronRunning: boolean;
  cronDaemon: string | null;
  timeZone: string;
}
