// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeEligibilityReasonCode, ComputeProtectionState } from '@servix/types';
import { t, tk } from '@/lib/i18n';

export function formatMillicores(m: number | null | undefined): string {
  if (m == null) return '—';
  const cores = m / 1000;
  return `${cores.toFixed(cores >= 10 ? 1 : 2)} CPU (${m} m)`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return '—';
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 100 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatBps(bps: number | null | undefined): string {
  if (bps == null) return t('Unlimited');
  return `${formatBytes(bps)}/s`;
}

export const PROTECTION_STATE_META: Record<
  ComputeProtectionState,
  { labelKey: string; badgeClass: string; textDescKey: string }
> = {
  disabled: {
    labelKey: tk('Disabled'),
    badgeClass: 'border-line bg-white/5 text-ink-2',
    textDescKey: tk('Contribution is administratively disabled; existing production services are unaffected.'),
  },
  normal: {
    labelKey: tk('Normal'),
    badgeClass: 'border-green/40 bg-green/10 text-green',
    textDescKey: tk('Healthy headroom; eligible shared capacity is advertised.'),
  },
  restricted: {
    labelKey: tk('Restricted'),
    badgeClass: 'border-amber/40 bg-amber/10 text-amber',
    textDescKey: tk('Resource pressure increasing; new shared admissions are restricted.'),
  },
  throttling: {
    labelKey: tk('Throttling'),
    badgeClass: 'border-amber/50 bg-amber/15 text-amber',
    textDescKey: tk('Shared CPU/I/O budgets dynamically reduced to preserve production headroom.'),
  },
  critical: {
    labelKey: tk('Critical'),
    badgeClass: 'border-red/50 bg-red/15 text-red',
    textDescKey: tk('Safety thresholds exceeded; eligible capacity withdrawn and diagnostic workloads reclaimed.'),
  },
  emergency_stop: {
    labelKey: tk('Emergency Stop'),
    badgeClass: 'border-red/60 bg-red/20 text-red',
    textDescKey: tk('Emergency stop active; all shared workloads halted until explicit administrator resume.'),
  },
  recovering: {
    labelKey: tk('Recovering'),
    badgeClass: 'border-brand/45 bg-brand/10 text-brand-2',
    textDescKey: tk('Pressure cleared; waiting for stabilization window before restoring capacity.'),
  },
};

export const REASON_LABELS: Record<ComputeEligibilityReasonCode, string> = {
  CONTRIBUTION_DISABLED: tk('Contribution disabled'),
  EMERGENCY_STOP_ACTIVE: tk('Emergency stop active'),
  NODE_OFFLINE: tk('Node offline'),
  TELEMETRY_STALE: tk('Telemetry stale'),
  TELEMETRY_UNAVAILABLE: tk('Telemetry unavailable'),
  PEER_NOT_AUTHORIZED: tk('Peer not authorized'),
  UNSUPPORTED_ENFORCEMENT: tk('OS enforcement unsupported'),
  CRITICAL_PRESSURE: tk('Critical resource pressure'),
  CRITICAL_SERVICE_UNHEALTHY: tk('Critical production service unhealthy'),
  SCHEDULE_INACTIVE: tk('Outside contribution schedule'),
  PROTECTION_CRITICAL: tk('Protection state: Critical'),
  PROTECTION_RESTRICTED: tk('Protection state: Restricted'),
  MAX_WORKLOADS_REACHED: tk('Concurrent workload limit reached'),
  ENFORCEMENT_NOT_VERIFIED: tk('Kernel enforcement not verified'),
  INSUFFICIENT_CPU: tk('Insufficient eligible CPU'),
  INSUFFICIENT_MEMORY: tk('Insufficient eligible memory'),
  INSUFFICIENT_STORAGE: tk('Insufficient eligible storage'),
};
