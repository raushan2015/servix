// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostService, HostServiceState, ServiceStartup } from '@servix/types';
import type { Tone } from '../components/status-dot';

export const STATE: Record<HostServiceState, [string, Tone]> = {
  running: ['Running', 'green'],
  exited: ['Exited', 'blue'],
  stopped: ['Stopped', 'red'],
  failed: ['Failed', 'red'],
  unknown: ['Unknown', 'gray'],
};

export const STARTUP: Record<ServiceStartup, [string, Tone]> = {
  enabled: ['Enabled', 'green'],
  disabled: ['Disabled', 'red'],
  static: ['Static', 'gray'],
  masked: ['Masked', 'amber'],
  indirect: ['Indirect', 'gray'],
  generated: ['Generated', 'gray'],
  unknown: ['Unknown', 'gray'],
};

/** Longer wording for the details card ("Enabled (starts at boot)"). */
export const STARTUP_LONG: Record<ServiceStartup, string> = {
  enabled: 'Enabled (starts at boot)',
  disabled: 'Disabled (manual start)',
  static: 'Static (started by other units)',
  masked: 'Masked (never starts)',
  indirect: 'Indirect (enabled by another unit)',
  generated: 'Generated at boot',
  unknown: 'Unknown',
};

export const isUp = (s: HostService) => s.state === 'running';

/** "2 days ago", "5 min ago". */
export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129_600) return `${Math.round(s / 3600)} hours ago`;
  const d = Math.round(s / 86_400);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${u[i]}`;
}
