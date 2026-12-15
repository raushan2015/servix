// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceState } from '@servix/types';
import { t } from '@/lib/i18n';

/** Inspector default: the Control Plane API. */
export const DEFAULT_SERVICE = 'control-plane-api';

/** "12d 6h 23m" since `iso`. */
export function uptimeSince(iso: string | null, now: number): string {
  if (!iso) return '–';
  let m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  const d = Math.floor(m / 1440);
  m -= d * 1440;
  const h = Math.floor(m / 60);
  m -= h * 60;
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m`;
}

/** 512 → "512 MB", 2150 → "2.1 GB" */
export function memory(mb: number | null): string {
  if (mb == null) return '–';
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

/** 12 → "12%", 0.4 → "0.4%" */
export const cpu = (pct: number | null) => (pct == null ? '–' : pct < 1 && pct > 0 ? `${pct.toFixed(1)}%` : `${Math.round(pct)}%`);

export const latency = (ms: number | null) => (ms == null ? '–' : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms} ms`);

export const STATE: Record<ServiceState, { label: string; dot: string; text: string }> = {
  online: { get label() { return t('Online'); }, dot: 'bg-green', text: 'text-green' },
  warning: { get label() { return t('Warning'); }, dot: 'bg-amber', text: 'text-amber' },
  offline: { get label() { return t('Offline'); }, dot: 'bg-red', text: 'text-red' },
};

export type ServiceTab = 'services' | 'containers' | 'databases' | 'storage' | 'network';

export const SERVICE_TABS: { id: ServiceTab; label: string }[] = [
  { id: 'services', get label() { return t('Services'); } },
  { id: 'containers', get label() { return t('Containers'); } },
  { id: 'databases', get label() { return t('Databases'); } },
  { id: 'storage', get label() { return t('Storage'); } },
  { id: 'network', get label() { return t('Network'); } },
];
