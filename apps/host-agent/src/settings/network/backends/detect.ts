// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetBackend, NetInterface } from '@servix/types';
import { isUnraid } from '../../unraid.js';
import { ifupdownDriver, ifupdownPresent } from './ifupdown.js';
import { netplanDriver, netplanPresent } from './netplan.js';
import { nmDriver, nmManages, nmRunning } from './network-manager.js';
import { networkdActive, networkdDriver } from './networkd.js';
import type { NetDriver } from './types.js';
import { wickedActive, wickedDriver } from './wicked.js';
import { unraidDriver } from './unraid.js';

let cached: { at: number; value: NetDriver[] } | null = null;

/** The configuration tools present on this host, most specific first. */
export async function presentDrivers(): Promise<NetDriver[]> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  const out: NetDriver[] = [];
  if (await isUnraid()) out.push(unraidDriver);
  else {
    const [np, nm, nd, wk, iu] = await Promise.all([netplanPresent(), nmRunning(), networkdActive(), wickedActive(), ifupdownPresent()]);
    // netplan renders to NetworkManager or networkd, so it goes first; ifupdown files
    // win over a NetworkManager that only reads them (ifupdown plugin, managed=false).
    if (np) out.push(netplanDriver);
    if (iu) out.push(ifupdownDriver);
    if (nm) out.push(nmDriver);
    if (wk) out.push(wickedDriver);
    if (nd) out.push(networkdDriver);
  }
  cached = { at: Date.now(), value: out };
  return out;
}

export const forgetDrivers = () => (cached = null);

/** The tool that configures this interface, else the one to set it up with. */
export async function driverFor(iface: NetInterface): Promise<{ driver: NetDriver | null; configured: boolean }> {
  const drivers = await presentDrivers();
  for (const d of drivers) {
    if (d === nmDriver && !(await nmManages(iface.name))) continue;
    if (await d.read(iface)) return { driver: d, configured: true };
  }
  // Nothing mentions it: the first tool that sets up new interfaces on this host.
  if (drivers.includes(nmDriver) && (await nmManages(iface.name))) return { driver: nmDriver, configured: false };
  return { driver: drivers.find((d) => d !== nmDriver) ?? null, configured: false };
}

export async function primaryBackend(): Promise<NetBackend | null> {
  return (await presentDrivers())[0]?.name ?? null;
}
