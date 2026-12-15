// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP, isIPv4 } from 'node:net';
import type { InterfaceConfig, NetInterface, NetPending, StaticRoute } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { bad, notFound } from '../../http.js';
import { driverFor } from './backends/detect.js';
import { sq, type ChangePlan, type IfaceSettings } from './backends/types.js';
import { IFNAME, listInterfaces } from './links.js';
import { applyWithRollback } from './pending.js';
import { routeTable } from './route-table.js';

export const SYSCTL_V6 = '/etc/sysctl.d/90-servix-ipv6.conf';

export async function findInterface(name: unknown): Promise<NetInterface> {
  if (typeof name !== 'string' || !IFNAME.test(name)) throw bad('INVALID_INPUT', 'Invalid interface name');
  const iface = (await listInterfaces()).find((i) => i.name === name);
  if (!iface) throw notFound(`Interface ${name}`);
  return iface;
}

/** Why an interface can't be configured here, else null. */
export function readOnlyReason(iface: NetInterface): string | null {
  if (iface.kind === 'loopback') return 'The loopback interface is fixed.';
  if (iface.managedBy) return `${iface.name} is created by ${iface.managedBy}; change it there.`;
  if (iface.master) return `${iface.name} is a port of ${iface.master}; its address settings are on ${iface.master}.`;
  return null;
}

const v6Disabled = async (name: string) => (await hostCmd(['cat', `/proc/sys/net/ipv6/conf/${name}/disable_ipv6`])).out.trim() === '1';

export async function interfaceConfig(name: unknown): Promise<InterfaceConfig> {
  const iface = await findInterface(name);
  const ro = readOnlyReason(iface);
  const { driver, configured } = ro ? { driver: null, configured: false } : await driverFor(iface);
  const saved = configured && driver ? await driver.read(iface) : null;
  const routes = await routeTable();
  const gw = routes.find((r) => r.family === 4 && r.destination === 'default' && r.dev === iface.name)?.gateway ?? null;
  // Not configured anywhere yet: describe what the interface runs with now.
  const live: IfaceSettings = {
    ipv4: { method: iface.ipv4.some((a) => a.dynamic) ? 'dhcp' : iface.ipv4.length ? 'static' : 'unknown', addresses: iface.ipv4.map((a) => a.cidr), gateway: gw },
    ipv6: { method: iface.ipv6.some((a) => a.scope === 'global' && !a.dynamic) ? 'static' : 'auto', addresses: iface.ipv6.filter((a) => a.scope === 'global' && !a.dynamic).map((a) => a.cidr) },
    dns: [],
    mtu: iface.mtu,
    routes: [],
  };
  const s = saved ?? live;
  return {
    name: iface.name,
    backend: driver?.name ?? null,
    source: saved?.source ?? null,
    ipv4: s.ipv4,
    ipv6: (await v6Disabled(iface.name)) ? { method: 'disabled', addresses: s.ipv6.addresses } : s.ipv6,
    dns: s.dns,
    mtu: s.mtu,
    routes: s.routes,
    readOnly: ro ?? (driver ? null : 'No network configuration tool Servix supports (netplan, NetworkManager, systemd-networkd, ifupdown, wicked, Unraid) was found on this server.'),
  };
}

const CIDR4 = (v: string) => {
  const [a, p] = v.split('/');
  return isIPv4(a ?? '') && /^\d{1,2}$/.test(p ?? '') && Number(p) >= 1 && Number(p) <= 32;
};
const CIDR6 = (v: string) => {
  const [a, p] = v.split('/');
  return isIP(a ?? '') === 6 && /^\d{1,3}$/.test(p ?? '') && Number(p) >= 1 && Number(p) <= 128;
};
const ip4ToInt = (ip: string) => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0);
/** Whether ip is inside cidr (IPv4). Pure (tested). */
export function inSubnet(ip: string, cidr: string): boolean {
  const [net, p] = cidr.split('/');
  const size = 2 ** (32 - Number(p));
  return Math.floor(ip4ToInt(ip) / size) === Math.floor(ip4ToInt(net!) / size);
}

/** Validate settings from the page. Pure (tested). */
export function checkSettings(b: Record<string, unknown>): IfaceSettings {
  const o = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const strs = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean).slice(0, max) : []);
  const v4 = o(b.ipv4);
  const v6 = o(b.ipv6);
  const m4 = v4.method;
  const m6 = v6.method;
  if (m4 !== 'dhcp' && m4 !== 'static' && m4 !== 'disabled') throw bad('INVALID_INPUT', 'Choose DHCP, static or disabled for IPv4');
  if (m6 !== 'auto' && m6 !== 'dhcp' && m6 !== 'static' && m6 !== 'disabled') throw bad('INVALID_INPUT', 'Choose automatic, DHCPv6, static or disabled for IPv6');
  const a4 = strs(v4.addresses, 8);
  const a6 = strs(v6.addresses, 8);
  const gw = typeof v4.gateway === 'string' && v4.gateway.trim() ? v4.gateway.trim() : null;
  if (m4 === 'static') {
    if (!a4.length) throw bad('INVALID_INPUT', 'A static IPv4 setup needs an address');
    const wrong = a4.find((a) => !CIDR4(a));
    if (wrong) throw bad('INVALID_INPUT', `"${wrong}" is not an IPv4 address with a prefix (e.g. 192.168.1.10/24)`);
    if (gw && !isIPv4(gw)) throw bad('INVALID_INPUT', `"${gw}" is not an IPv4 address`);
    if (gw && !a4.some((a) => inSubnet(gw, a))) throw bad('INVALID_INPUT', `The gateway ${gw} is not in the interface's subnet`);
  }
  if (m6 === 'static') {
    if (!a6.length) throw bad('INVALID_INPUT', 'A static IPv6 setup needs an address');
    const wrong = a6.find((a) => !CIDR6(a));
    if (wrong) throw bad('INVALID_INPUT', `"${wrong}" is not an IPv6 address with a prefix (e.g. 2001:db8::10/64)`);
  }
  const dns = strs(b.dns, 8);
  const badDns = dns.find((d) => !isIP(d));
  if (badDns) throw bad('INVALID_INPUT', `"${badDns}" is not an IP address`);
  const mtu = b.mtu == null || b.mtu === '' ? null : Number(b.mtu);
  if (mtu != null && (!Number.isInteger(mtu) || mtu < 576 || mtu > 9216)) throw bad('INVALID_INPUT', 'MTU must be between 576 and 9216');
  const routes: StaticRoute[] = (Array.isArray(b.routes) ? b.routes : []).slice(0, 32).map((r) => {
    const x = o(r);
    const to = String(x.to ?? '').trim();
    const via = String(x.via ?? '').trim();
    const metric = x.metric == null || x.metric === '' ? null : Number(x.metric);
    if (!CIDR4(to)) throw bad('INVALID_INPUT', `"${to}" is not a destination network (e.g. 10.0.0.0/8)`);
    if (!isIPv4(via)) throw bad('INVALID_INPUT', `"${via}" is not a gateway address`);
    if (metric != null && (!Number.isInteger(metric) || metric < 0 || metric > 65535)) throw bad('INVALID_INPUT', 'Route metric must be 0–65535');
    return { to, via, metric };
  });
  return { ipv4: { method: m4, addresses: m4 === 'static' ? a4 : [], gateway: m4 === 'static' ? gw : null }, ipv6: { method: m6, addresses: m6 === 'static' ? a6 : [] }, dns, mtu, routes };
}

/** Keep the IPv6 on/off sysctl for this interface in step with the settings (persisted in sysctl.d). */
export async function withIpv6Switch(name: string, s: IfaceSettings, plan: ChangePlan): Promise<ChangePlan> {
  const off = s.ipv6.method === 'disabled';
  const was = await v6Disabled(name);
  const text = (await hostRead(SYSCTL_V6)) ?? '';
  // sysctl reads dots as separators: an interface with a dot in its name (enp1s0.10) needs the slash form.
  const key = name.includes('.') ? `net/ipv6/conf/${name}/disable_ipv6` : `net.ipv6.conf.${name}.disable_ipv6`;
  // A VLAN being created appears a moment after the network tool returns.
  const ready = `for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do [ -e ${sq(`/proc/sys/net/ipv6/conf/${name}`)} ] && break; sleep 0.5; done`;
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith(`${key} `) && !l.startsWith(`${key}=`));
  const next = `${[...(lines.length ? lines : ['# Managed by Servix (My Server › Settings › Network)']), ...(off ? [`${key} = 1`] : [])].join('\n')}\n`;
  // Nothing to do only when IPv6 stays on; "off" is always applied after the network tool ran (wicked and others switch it back on).
  if (!off && !was && next === (text || next)) return plan;
  return {
    files: [...plan.files, SYSCTL_V6],
    run: async () => {
      await plan.run();
      await hostWrite(SYSCTL_V6, next);
    },
    apply: `${plan.apply}; ${ready}; sysctl -q -w ${sq(`${key}=${off ? 1 : 0}`)}`,
    revert: `${plan.revert ?? plan.apply}; sysctl -q -w ${sq(`${key}=${was ? 1 : 0}`)}`,
  };
}

const describe = (name: string, s: IfaceSettings) => `${name}: ${s.ipv4.method === 'static' ? `static ${s.ipv4.addresses.join(', ')}${s.ipv4.gateway ? ` via ${s.ipv4.gateway}` : ''}` : s.ipv4.method === 'dhcp' ? 'DHCP' : 'IPv4 off'}, IPv6 ${s.ipv6.method}${s.mtu ? `, MTU ${s.mtu}` : ''}`;

/** Save and apply an interface's IP settings (rolled back unless confirmed). */
export async function setInterfaceConfig(body: Record<string, unknown>): Promise<NetPending> {
  const iface = await findInterface(body.name);
  const ro = readOnlyReason(iface);
  if (ro) throw bad('READ_ONLY', ro);
  const s = checkSettings(body);
  const { driver } = await driverFor(iface);
  if (!driver) throw bad('NO_BACKEND', 'No supported network configuration tool was found on this server');
  const plan = await withIpv6Switch(iface.name, s, await driver.write(iface, s));
  return applyWithRollback(describe(iface.name, s), plan);
}
