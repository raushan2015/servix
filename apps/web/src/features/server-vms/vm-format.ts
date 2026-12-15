// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmIso, VmItem, VmTemplate } from '@servix/types';

export { size, since } from '../server-docker/docker-format';

export const STATE_LOOK: Record<string, [string, string, string]> = {
  running: ['Running', 'text-green', 'bg-green'],
  shutoff: ['Stopped', 'text-red', 'bg-red'],
  paused: ['Paused', 'text-brand-2', 'bg-brand-2'],
  suspended: ['Suspended', 'text-brand-2', 'bg-brand-2'],
  crashed: ['Crashed', 'text-red', 'bg-red'],
  other: ['Unknown', 'text-ink-2', 'bg-subtle'],
};

/** "12 days, 4 hours" */
export function uptimeLong(iso: string | null, now: number): string {
  if (!iso) return '-';
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const n = (v: number, u: string) => `${v} ${u}${v === 1 ? '' : 's'}`;
  return d
    ? `${n(d, 'day')}, ${n(h, 'hour')}`
    : h
      ? `${n(h, 'hour')}, ${n(m, 'minute')}`
      : n(Math.max(1, m), 'minute');
}

/** "12 minutes ago", "3 hours ago", "2 days ago" */
export function ago(iso: string, now: number): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  const n = (v: number, u: string) => `${v} ${u}${v === 1 ? '' : 's'} ago`;
  if (s < 60) return 'just now';
  if (s < 3600) return n(Math.floor(s / 60), 'minute');
  if (s < 86_400) return n(Math.floor(s / 3600), 'hour');
  return n(Math.floor(s / 86_400), 'day');
}

export const pct = (a: number | null | undefined, b: number | null | undefined) =>
  a != null && b ? Math.min(100, Math.round((a / b) * 100)) : 0;

export const isRunning = (v: Pick<VmItem, 'state'>) => v.state === 'running';
export const isPaused = (v: Pick<VmItem, 'state'>) =>
  v.state === 'paused' || v.state === 'suspended';

/** The ISOs on the server that install a template's system (told by file name). */
export function isosFor(t: VmTemplate, isos: VmIso[]): VmIso[] {
  const match = new RegExp(t.isoMatch, 'i');
  return isos.filter((i) => match.test(i.name));
}
