// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface } from '@servix/types';
import { AgentError } from '../../../http.js';
import { cfgIndex, cfgVars, NETWORK_CFG, readNetworkCfg, removeCfgVar, setCfgVar, writeNetworkCfg } from '../unraid-cfg.js';
import { maskToPrefix, prefixToMask, splitCidr, type ChangePlan, type IfaceSettings, type NetDriver } from './types.js';

/**
 * Unraid: network.cfg on the flash drive, applied by rc.inet1. Keys are
 * indexed per interface (USE_DHCP[0], IPADDR[0]…); newer releases add a
 * second index for extra addresses (IPADDR[0,1]).
 */
const key = (vars: Record<string, string>, base: string, i: number) => [`${base}[${i}]`, `${base}[${i},0]`, `${base}[${i}:0]`].find((k) => k in vars) ?? `${base}[${i}]`;

/** Settings for interface index i. Pure (tested). */
export function fromNetworkCfg(vars: Record<string, string>, i: number): IfaceSettings {
  const g = (b: string) => vars[key(vars, b, i)];
  const addr = g('IPADDR');
  const mask = g('NETMASK');
  const addr6 = g('IPADDR6');
  const mtu = Number(g('MTU'));
  const proto = g('PROTOCOL') ?? 'ipv4';
  return {
    ipv4: { method: proto === 'ipv6' ? 'disabled' : g('USE_DHCP') === 'yes' ? 'dhcp' : addr ? 'static' : 'disabled', addresses: addr ? [`${addr}/${mask ? maskToPrefix(mask) : 24}`] : [], gateway: g('GATEWAY') ?? (i === 0 ? (vars.GATEWAY ?? null) : null) },
    ipv6: { method: proto === 'ipv4' ? 'disabled' : g('USE_DHCP6') === 'yes' ? 'auto' : addr6 ? 'static' : 'auto', addresses: addr6 ? [`${addr6}/${g('NETMASK6') ?? 64}`] : [] },
    dns: [],
    mtu: Number.isFinite(mtu) && mtu > 0 ? mtu : null,
    routes: [],
  };
}

/** network.cfg with interface i's keys set. Pure (tested). */
export function toNetworkCfg(text: string, i: number, s: IfaceSettings): string {
  const vars = cfgVars(text);
  const set = (b: string, v: string | null) => {
    const k = key(vars, b, i);
    text = v == null ? removeCfgVar(text, k) : setCfgVar(text, k, v);
  };
  const v4 = s.ipv4.method !== 'disabled';
  const v6 = s.ipv6.method !== 'disabled';
  set('PROTOCOL', v4 && v6 ? 'ipv4+ipv6' : v6 ? 'ipv6' : 'ipv4');
  set('USE_DHCP', s.ipv4.method === 'dhcp' ? 'yes' : 'no');
  const a = s.ipv4.method === 'static' && s.ipv4.addresses[0] ? splitCidr(s.ipv4.addresses[0]) : null;
  set('IPADDR', a?.address ?? null);
  set('NETMASK', a ? prefixToMask(a.prefix) : null);
  const gwKey = !(`GATEWAY[${i}]` in vars) && i === 0 && 'GATEWAY' in vars ? 'GATEWAY' : null;
  if (gwKey) text = s.ipv4.method === 'static' && s.ipv4.gateway ? setCfgVar(text, gwKey, s.ipv4.gateway) : removeCfgVar(text, gwKey);
  else set('GATEWAY', s.ipv4.method === 'static' ? s.ipv4.gateway : null);
  set('USE_DHCP6', s.ipv6.method === 'static' ? 'no' : v6 ? 'yes' : null);
  const a6 = s.ipv6.method === 'static' && s.ipv6.addresses[0] ? splitCidr(s.ipv6.addresses[0]) : null;
  set('IPADDR6', a6?.address ?? null);
  set('NETMASK6', a6 ? String(a6.prefix) : null);
  set('MTU', s.mtu ? String(s.mtu) : null);
  return text;
}

export const unraidDriver: NetDriver = {
  name: 'unraid',
  async read(iface: NetInterface) {
    const vars = cfgVars(await readNetworkCfg());
    const i = cfgIndex(vars, iface.name);
    return i == null ? null : { ...fromNetworkCfg(vars, i), source: NETWORK_CFG };
  },
  async write(iface, s): Promise<ChangePlan> {
    if (s.routes.length) throw new AgentError(422, 'UNSUPPORTED', 'On Unraid, static routes are added in Settings › Network Settings › Routing Table');
    if (s.ipv4.addresses.length > 1) throw new AgentError(422, 'UNSUPPORTED', 'Unraid takes one IPv4 address per interface here');
    const text = await readNetworkCfg();
    const i = cfgIndex(cfgVars(text), iface.name);
    if (i == null) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} is a member port on Unraid; change the settings of the interface that holds the address (usually br0 or bond0)`);
    return { files: [NETWORK_CFG], run: () => writeNetworkCfg(toNetworkCfg(text, i, s)), apply: '/etc/rc.d/rc.inet1 restart' };
  },
};
