// Author: RAUSHAN KUMAR CHAUDHARY
export interface ResourcePolicy {
  revision: number;
  enabled: boolean;
  cpuThresholdPct: number;
  reserveMiB: number;
  backgroundCpuPct: number;
  backgroundMemoryMiB: number;
  idleMinutes: number;
  deferTagged: boolean;
  units: string[];
  apps: string[];
}

export interface ResourceSample {
  cpuPct: number;
  availableMiB: number;
  ioPressure: number | null;
  memoryPressure: number | null;
  sampledAt: string;
}

export interface ResourceManagerView {
  policy: ResourcePolicy;
  sample: ResourceSample | null;
  pressure: 'unknown' | 'normal' | 'busy' | 'critical' | 'recovering';
  quiet: boolean;
  processes: { pid: number; name: string; cpuPct: number; rss: number }[];
  units: { name: string; limited: boolean; available: boolean }[];
  apps: { id: string; name: string; port: number; sleeping: boolean; listening: boolean }[];
  issues: string[];
  events: { at: string; action: 'limit' | 'restore' | 'sleep' | 'wake' | 'defer'; target: string }[];
}
