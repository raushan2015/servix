// Author: RAUSHAN KUMAR CHAUDHARY
/** Systems page (docs/design/mockups/Systems-page.PNG). */
export type ServiceState = 'online' | 'warning' | 'offline';

export interface ServiceItem {
  id: string;
  /** Stable slug, e.g. "control-plane-api". */
  key: string;
  name: string;
  type: string;
  /** Tab grouping: services | containers | databases | storage | network. */
  kinds: string[];
  description: string | null;
  version: string | null;
  status: ServiceState;
  endpoint: string | null;
  cpuPct: number | null;
  memoryMb: number | null;
  uptimePct: number | null;
  startedAt: string | null;
  lastSeenAt: string | null;
  /** Measured by the API right now (vs. last value reported to the registry). */
  live: boolean;
  /** Set when the service is a module inside another process (CPU/memory are that process's). */
  runsIn: string | null;
  /** Runs in its own container on this server: Restart restarts it (server:manage). */
  restartable: boolean;
}

export interface SystemsOverview {
  health: { pct: number; operational: boolean };
  services: { online: number; total: number; warning: number; offline: number };
  alerts: { total: number; critical: number; warning: number };
  uptime: { pct: number; since: string | null };
}

export interface ServiceDependency {
  name: string;
  status: 'connected' | 'degraded' | 'disconnected';
}

export interface RequestLogLine {
  at: string;
  method: string;
  path: string;
  status: number;
  ms: number;
}

export interface ServiceDetail extends ServiceItem {
  slug: string;
  requests24h: number | null;
  avgLatencyMs: number | null;
  errorRatePct: number | null;
  /** Requests per hour, oldest → newest (24 buckets); null when not measured. */
  requestsByHour: number[] | null;
  dependencies: ServiceDependency[];
  config: [string, string][];
  logs: RequestLogLine[];
}

export interface SystemResources {
  cpu: { pct: number; cores: number };
  memory: { pct: number; usedGb: number; totalGb: number };
  disk: { pct: number; usedGb: number; totalGb: number };
  network: { pct: number; upMbps: number; downMbps: number };
  sampledAt: string;
  /** "now" = latest 5 s sample; "24h" = average of the last 24 hours. */
  window: 'now' | '24h';
}

export interface SystemEventItem {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  severity: 'info' | 'success' | 'warning' | 'critical';
  createdAt: string;
}

export interface HealthCheckResult {
  service: string;
  ok: boolean;
  checks: { name: string; ok: boolean; ms: number; detail?: string }[];
}
