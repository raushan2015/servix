// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from './i18n';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** 12100000000 → "12.1 GB" (decimal units, like drive labels). */
export function bytes(n: number | null | undefined, digits = 1): string {
  if (n == null || Number.isNaN(n)) return '—';
  let v = n;
  let i = 0;
  while (v >= 1000 && i < UNITS.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : digits)} ${UNITS[i]}`;
}

/** Binary GiB for RAM, labelled GB as operating systems do ("24.0 GB"). */
export const ramGb = (n: number | null | undefined, digits = 1): string =>
  n == null ? '—' : `${(n / 1024 ** 3).toFixed(digits)} GB`;

/** bytes/s → "12.4 MB/s" */
export const rate = (n: number | null | undefined): string => `${bytes(n)}/s`;

/** "12 days, 6 hours, 24 minutes" */
export function uptimeLong(seconds: number | null | undefined): string {
  if (seconds == null || seconds < 0) return '—';
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const p = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`;
  return [d && p(d, 'day'), (d || h) && p(h, 'hour'), p(m, 'minute')].filter(Boolean).join(', ');
}

export function hhmm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

export function relativeMinutesAgo(timestampMs: number | null | undefined, nowMs = Date.now()): string {
  if (!timestampMs) return t('Just now');
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return t('Just now');
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return t('Last updated {count} min ago', { count: mins });
  const hours = Math.floor(mins / 60);
  return t('Last updated {count} h ago', { count: hours });
}
