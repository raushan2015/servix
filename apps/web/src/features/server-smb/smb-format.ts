// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from '@/lib/i18n';

export { bytes, pct } from '@/features/server-storage/storage-format';

/** "12.4 MB/s" */
export function speed(bps: number): string {
  if (bps < 1000) return `${Math.round(bps)} B/s`;
  if (bps < 1e6) return `${(bps / 1e3).toFixed(1)} KB/s`;
  return `${(bps / 1e6).toFixed(1)} MB/s`;
}

/** "12d 6h 23m" */
export function uptime(sec: number | null): string {
  if (sec == null) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m`;
}

/** Folder colours, cycled by name so a share keeps its colour. */
const FOLDER_COLORS = ['#f5c542', '#f97352', '#f472b6', '#60a5fa', '#34d399', '#a78bfa', '#f43f5e', '#fbbf24', '#22d3ee'];
export function folderColor(name: string): string {
  let h = 0;
  for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FOLDER_COLORS[h % FOLDER_COLORS.length]!;
}

export const LEVEL_LABEL = { get full() { return t('Full Control'); }, get write() { return t('Read/Write'); }, get read() { return t('Read Only'); }, get none() { return t('No Access'); } } as const;
