// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetworkOverview } from '@servix/types';
import { dnsSettings } from '../dns/resolver.js';
import { driverFor, primaryBackend } from './backends/detect.js';
import { readOnlyReason } from './config.js';
import { listInterfaces } from './links.js';
import { pendingChange } from './pending.js';
import { routeTable } from './route-table.js';
import type { NetTraffic } from './traffic.js';

const AUTO = ['kernel', 'dhcp', 'ra', 'redirect'];

export async function networkOverview(traffic: NetTraffic): Promise<NetworkOverview> {
  const [interfaces, routes, dns, backend, pending] = await Promise.all([listInterfaces(), routeTable(), dnsSettings(), primaryBackend(), pendingChange()]);
  for (const i of interfaces) {
    const r = traffic.rate(i.name);
    i.rxRate = r?.rx ?? null;
    i.txRate = r?.tx ?? null;
  }
  // Mark routes that are saved in their interface's configuration.
  const devs = [...new Set(routes.filter((r) => r.family === 4 && r.gateway && r.destination !== 'default' && !AUTO.includes(r.protocol ?? '')).map((r) => r.dev!))];
  for (const dev of devs) {
    const iface = interfaces.find((i) => i.name === dev);
    if (!iface || readOnlyReason(iface)) continue;
    const { driver, configured } = await driverFor(iface);
    const saved = configured && driver ? ((await driver.read(iface))?.routes ?? []) : [];
    for (const r of routes) if (r.dev === dev && saved.some((s) => s.to === r.destination && s.via === r.gateway)) r.saved = true;
  }
  const d4 = routes.find((r) => r.family === 4 && r.destination === 'default' && r.gateway);
  const d6 = routes.find((r) => r.family === 6 && r.destination === 'default' && r.gateway);
  return {
    interfaces: interfaces.filter((i) => i.kind !== 'loopback'),
    routes,
    defaultRoute: d4 ? { gateway: d4.gateway!, dev: d4.dev ?? '', metric: d4.metric } : null,
    defaultRoute6: d6 ? { gateway: d6.gateway!, dev: d6.dev ?? '' } : null,
    dns,
    backend,
    primary: d4?.dev ?? d6?.dev ?? null,
    pending,
  };
}
