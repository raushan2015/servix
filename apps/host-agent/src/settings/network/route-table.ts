// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetRoute } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';

interface IpRoute {
  dst: string;
  gateway?: string;
  dev?: string;
  metric?: number;
  protocol?: string;
  scope?: string;
  type?: string;
}

/** Main-table routes, minus IPv6 link-local and multicast plumbing. Pure (tested). */
export function parseRoutes(json: string, family: 4 | 6): NetRoute[] {
  let rows: IpRoute[];
  try {
    rows = JSON.parse(json || '[]') as IpRoute[];
  } catch {
    return [];
  }
  return rows
    .filter((r) => !r.type || r.type === 'unicast')
    .filter((r) => family === 4 || !/^(fe80|ff[0-9a-f]{2}):/i.test(r.dst))
    .map((r) => ({ family, destination: r.dst, gateway: r.gateway ?? null, dev: r.dev ?? null, metric: r.metric ?? (family === 4 ? 0 : null), protocol: r.protocol ?? (family === 4 ? 'boot' : null), scope: r.scope ?? null, saved: false }));
}

export async function routeTable(): Promise<NetRoute[]> {
  const [v4, v6] = await Promise.all([hostCmd(['ip', '-j', '-4', 'route', 'show', 'table', 'main']), hostCmd(['ip', '-j', '-6', 'route', 'show', 'table', 'main'])]);
  const routes = [...parseRoutes(v4.out, 4), ...parseRoutes(v6.out, 6)];
  // Default route first, then by metric.
  return routes.sort((a, b) => a.family - b.family || Number(b.destination === 'default') - Number(a.destination === 'default') || (a.metric ?? 0) - (b.metric ?? 0));
}
