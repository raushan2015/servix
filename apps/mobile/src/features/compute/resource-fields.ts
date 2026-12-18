// Author: RAUSHAN KUMAR CHAUDHARY
import { tk } from '@/lib/i18n';

export const resourceFields = [
  ['cpuThresholdPct', tk('CPU pressure threshold (%)'), 50, 98],
  ['reserveMiB', tk('Free RAM reserve (MiB)'), 256, 1048576],
  ['backgroundCpuPct', tk('CPU cap per service (% of one core)'), 10, 400],
  ['backgroundMemoryMiB', tk('Soft RAM limit per service (MiB)'), 256, 1048576],
  ['idleMinutes', tk('Sleep after inactivity (minutes)'), 5, 1440],
] as const;

export const pressureLabels = {
  unknown: tk('Waiting for samples'), normal: tk('Normal'), busy: tk('Busy'),
  critical: tk('Critical'), recovering: tk('Recovering'),
};

export const actionLabels = {
  limit: tk('Limits applied'), restore: tk('Limits restored'), sleep: tk('App asleep'),
  wake: tk('App started'), defer: tk('Waiting for quieter traffic'),
};

export function toggleTarget(selected: string[], id: string) {
  return selected.includes(id) ? selected.filter(v => v !== id) : [...selected, id];
}
