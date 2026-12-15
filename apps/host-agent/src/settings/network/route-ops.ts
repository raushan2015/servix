// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP, isIPv4 } from 'node:net';
import type { NetPending } from '@servix/types';
import { bad } from '../../http.js';
import { driverFor } from './backends/detect.js';
import { sq } from './backends/types.js';
import { findInterface, interfaceConfig } from './config.js';
import { applyWithRollback } from './pending.js';

const AUTO = ['kernel', 'dhcp', 'ra', 'redirect'];

function routeSpec(b: Record<string, unknown>) {
  const to = String(b.destination ?? '').trim();
  const via = typeof b.gateway === 'string' && b.gateway.trim() ? b.gateway.trim() : null;
  const metric = b.metric == null || b.metric === '' ? null : Number(b.metric);
  const okDest = to === 'default' || /^[0-9a-f.:]+\/\d{1,3}$/i.test(to) || isIP(to) !== 0;
  if (!okDest) throw bad('INVALID_INPUT', `"${to}" is not a destination (e.g. 10.0.0.0/8 or default)`);
  if (via && !isIP(via)) throw bad('INVALID_INPUT', `"${via}" is not a gateway address`);
  if (metric != null && (!Number.isInteger(metric) || metric < 0 || metric > 4294967295)) throw bad('INVALID_INPUT', 'Invalid metric');
  return { to, via, metric, v6: to.includes(':') || (via?.includes(':') ?? false) };
}

const args = (r: ReturnType<typeof routeSpec>, dev: string) => `${r.v6 ? '-6 ' : '-4 '}route %s ${sq(r.to)}${r.via ? ` via ${sq(r.via)}` : ''} dev ${dev}${r.metric != null ? ` metric ${r.metric}` : ''}`;

/**
 * Add a route. `persist` saves it in the interface's configuration (IPv4
 * static routes); otherwise it lasts until the next restart. Either way it is
 * rolled back unless confirmed (a wrong default route cuts the server off).
 */
export async function addRoute(b: Record<string, unknown>): Promise<NetPending> {
  const iface = await findInterface(b.dev);
  const r = routeSpec(b);
  if (b.persist === true) {
    if (r.v6 || r.to === 'default' || !r.via || !isIPv4(r.via)) throw bad('INVALID_INPUT', 'Saved routes are IPv4 networks through a gateway; set the default gateway in IP Configuration');
    const cfg = await interfaceConfig(iface.name);
    if (cfg.readOnly) throw bad('READ_ONLY', cfg.readOnly);
    if (!cfg.source || cfg.ipv4.method === 'unknown') throw bad('NOT_CONFIGURED', `${iface.name} has no saved IP configuration yet; save one in IP Configuration first`);
    const { driver } = await driverFor(iface);
    if (!driver) throw bad('NO_BACKEND', 'No supported network configuration tool was found');
    const s = { ...cfg, routes: [...cfg.routes.filter((x) => x.to !== r.to), { to: r.to, via: r.via, metric: r.metric }] };
    return applyWithRollback(`Add route ${r.to} via ${r.via} (${iface.name}, saved)`, await driver.write(iface, s));
  }
  const a = args(r, iface.name);
  return applyWithRollback(`Add route ${r.to}${r.via ? ` via ${r.via}` : ''} on ${iface.name}`, { files: [], run: async () => undefined, apply: `ip ${a.replace('%s', 'add')}`, revert: `ip ${a.replace('%s', 'del')}` });
}

/** Delete a route (and drop it from the saved configuration when it is saved there). */
export async function deleteRoute(b: Record<string, unknown>): Promise<NetPending> {
  const iface = await findInterface(b.dev);
  const r = routeSpec(b);
  if (typeof b.protocol === 'string' && AUTO.includes(b.protocol)) throw bad('READ_ONLY', 'This route comes from an address or DHCP and returns by itself; change the interface’s IP configuration instead');
  const cfg = await interfaceConfig(iface.name);
  const saved = cfg.routes.find((x) => x.to === r.to && (!r.via || x.via === r.via));
  if (saved && !cfg.readOnly) {
    const { driver } = await driverFor(iface);
    if (driver) return applyWithRollback(`Remove saved route ${r.to} via ${saved.via} (${iface.name})`, await driver.write(iface, { ...cfg, routes: cfg.routes.filter((x) => x !== saved) }));
  }
  const a = args(r, iface.name);
  return applyWithRollback(`Delete route ${r.to} on ${iface.name}`, { files: [], run: async () => undefined, apply: `ip ${a.replace('%s', 'del')}`, revert: `ip ${a.replace('%s', 'add')}` });
}
