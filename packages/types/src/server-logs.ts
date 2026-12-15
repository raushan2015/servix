// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Logs: journald, /var/log files, Docker containers and the kernel ring buffer. */

export type LogLevel = 'debug' | 'info' | 'warning' | 'error' | 'critical';

export type LogCategory = 'system' | 'service' | 'application' | 'security' | 'docker' | 'kernel' | 'custom';

export interface LogSource {
  /** "journal", "unit:nginx.service", "file:/var/log/syslog", "docker:web", "kernel", "custom:/opt/app/app.log"… */
  id: string;
  category: LogCategory;
  label: string;
  kind: 'journal' | 'unit' | 'file' | 'docker' | 'kernel';
  /** File on the host (or the journal directory). */
  path: string | null;
  /** Delete Logs empties it. */
  deletable: boolean;
}

export interface LogEntry {
  id: string;
  at: string | null;
  host: string | null;
  /** Program / identifier ("systemd", "nginx", "kernel"). */
  service: string;
  pid: number | null;
  level: LogLevel;
  message: string;
  /** The line as it appears in the log. */
  raw: string;
  /** Executable or file the entry came from. */
  origin: string | null;
  unit: string | null;
}

export interface LogStats {
  /** Last 24 hours. */
  total: number;
  /** The 24 hours before that (for "+12% vs yesterday"). */
  previousTotal: number;
  levels: { info: number; warning: number; error: number; critical: number };
  /** Entries per hour, oldest first (24 buckets ending now). */
  hourly: number[];
  backend: 'journald' | 'syslog';
  collectedAt: string;
}

export interface LogQueryResult {
  source: LogSource;
  entries: LogEntry[];
  /** More entries matched than were returned. */
  truncated: boolean;
}
