// Author: RAUSHAN KUMAR CHAUDHARY
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** 12100000000 → "12.1 GB" (decimal units, like drive labels). */
export function bytes(n: number | null | undefined, digits = 1): string {
  if (n == null) return '—';
  let v = n;
  let i = 0;
  while (v >= 1000 && i < UNITS.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : digits)} ${UNITS[i]}`;
}

/** Binary GiB for RAM, labelled GB as operating systems do ("24 GB"). */
export const ramGb = (n: number, digits = 1) => `${(n / 1024 ** 3).toFixed(digits)} GB`;

/** bytes/s → "12.4 MB/s" */
export const rate = (n: number) => `${bytes(n)}/s`;

export const mbps = (n: number) => n / 1_000_000;

/** "12 days, 6 hours, 24 minutes" */
export function uptimeLong(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const p = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`;
  return [d && p(d, 'day'), (d || h) && p(h, 'hour'), p(m, 'minute')].filter(Boolean).join(', ');
}

export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const dateTime = (iso: string) =>
  `${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
