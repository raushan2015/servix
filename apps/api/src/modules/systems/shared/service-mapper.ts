// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceItem, ServiceState } from '@servix/types';
import { serviceMeta, slugify } from './service-catalog.js';

type Row = {
  id: string;
  name: string;
  type: string;
  version: string | null;
  status: ServiceState;
  endpoint: string | null;
  cpuPct: number | null;
  memoryMb: number | null;
  uptimePct: number | null;
  startedAt: Date | null;
  lastSeenAt: Date | null;
};

/** A probed service counts as live while the monitor has seen it in the last 3 minutes. */
const LIVE_WINDOW_MS = 3 * 60_000;

export function toServiceItem(r: Row, now = Date.now()): ServiceItem {
  const meta = serviceMeta(r.name);
  return {
    id: r.id,
    key: slugify(r.name),
    name: r.name,
    type: r.type,
    kinds: meta.kinds,
    description: meta.description || null,
    version: r.version,
    status: r.status,
    endpoint: r.endpoint,
    cpuPct: r.cpuPct,
    memoryMb: r.memoryMb,
    uptimePct: r.uptimePct,
    startedAt: r.startedAt?.toISOString() ?? null,
    lastSeenAt: r.lastSeenAt?.toISOString() ?? null,
    runsIn: meta.probe === 'in-api' ? 'Control Plane API' : null,
    restartable: !!meta.compose,
    live: !!meta.probe && !!r.lastSeenAt && now - r.lastSeenAt.getTime() < LIVE_WINDOW_MS,
  };
}
