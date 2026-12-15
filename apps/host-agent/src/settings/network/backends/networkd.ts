// Author: RAUSHAN KUMAR CHAUDHARY
import { posix } from 'node:path';
import type { NetInterface, StaticRoute } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWrite } from '../../../host-fs.js';
import { AgentError } from '../../../http.js';
import { isV6, type ChangePlan, type IfaceSettings, type NetDriver, type NewGroup, type NewVlan, seq } from './types.js';

/**
 * systemd-networkd without netplan (Debian/Arch/Fedora CoreOS servers, containers):
 * .network files. networkd uses the first file (by name, /etc shadowing
 * /run and /usr/lib) whose [Match] fits, so ours is named to sort first.
 */
export interface IniSection {
  name: string;
  lines: string[];
}

/** Sections with their raw lines (comments kept). Pure (tested). */
export function parseIni(text: string): IniSection[] {
  const out: IniSection[] = [{ name: '', lines: [] }];
  for (const line of text.split('\n')) {
    const m = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (m) out.push({ name: m[1]!, lines: [] });
    else out[out.length - 1]!.lines.push(line);
  }
  return out;
}

export const renderIni = (s: IniSection[]) =>
  `${s
    .map((x) => (x.name ? [`[${x.name}]`, ...x.lines] : x.lines).join('\n'))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;

const values = (sec: IniSection | undefined, key: string) =>
  (sec?.lines ?? [])
    .map((l) => new RegExp(`^\\s*${key}\\s*=\\s*(.*)$`).exec(l)?.[1]?.trim())
    .filter((v): v is string => v != null)
    .flatMap((v) => (v === '' ? [] : v.split(/\s+/)));

/** Settings from a .network file. Pure (tested). */
export function fromNetworkFile(text: string): IfaceSettings {
  const secs = parseIni(text);
  const net = secs.find((s) => s.name === 'Network');
  const addrs = [...values(net, 'Address'), ...secs.filter((s) => s.name === 'Address').flatMap((s) => values(s, 'Address'))];
  const dhcp = (values(net, 'DHCP')[0] ?? 'no').toLowerCase();
  const routeSecs = secs.filter((s) => s.name === 'Route');
  const gw4 = [...values(net, 'Gateway'), ...routeSecs.filter((s) => !values(s, 'Destination').length).flatMap((s) => values(s, 'Gateway'))].find((g) => !isV6(g) && g !== '_dhcp4') ?? null;
  const v4 = addrs.filter((a) => !isV6(a));
  const v6 = addrs.filter(isV6);
  const ra = (values(net, 'IPv6AcceptRA')[0] ?? '').toLowerCase();
  const ll = (values(net, 'LinkLocalAddressing')[0] ?? '').toLowerCase();
  const mtu = Number(values(secs.find((s) => s.name === 'Link'), 'MTUBytes')[0]);
  return {
    ipv4: { method: ['yes', 'ipv4', 'true', 'both'].includes(dhcp) ? 'dhcp' : v4.length ? 'static' : 'disabled', addresses: v4, gateway: gw4 },
    ipv6: { method: ['yes', 'ipv6', 'true', 'both'].includes(dhcp) ? 'dhcp' : v6.length ? 'static' : ra === 'no' || ll === 'no' || ll === 'ipv4' ? 'disabled' : 'auto', addresses: v6 },
    dns: values(net, 'DNS').filter((a) => !isV6(a)),
    mtu: Number.isFinite(mtu) && mtu > 0 ? mtu : null,
    routes: routeSecs
      .map((s): StaticRoute | null => {
        const to = values(s, 'Destination')[0];
        const via = values(s, 'Gateway')[0];
        const metric = values(s, 'Metric')[0];
        return to && via && !isV6(to) ? { to, via, metric: metric ? Number(metric) : null } : null;
      })
      .filter((r): r is StaticRoute => !!r),
  };
}

const MANAGED_NET = /^\s*(DHCP|Address|Gateway|DNS|IPv6AcceptRA)\s*=/;

/** The file with managed keys replaced (other sections and keys kept). Pure (tested). */
export function toNetworkFile(text: string, name: string, s: IfaceSettings): string {
  let secs = parseIni(text || `# Managed by Servix (My Server › Settings › Network)\n[Match]\nName=${name}\n`);
  secs = secs.filter((x) => x.name !== 'Address' && x.name !== 'Route');
  let net = secs.find((x) => x.name === 'Network');
  if (!net) secs.push((net = { name: 'Network', lines: [] }));
  net.lines = net.lines.filter((l) => !MANAGED_NET.test(l));
  while (net.lines.length && net.lines[net.lines.length - 1]!.trim() === '') net.lines.pop();
  const d4 = s.ipv4.method === 'dhcp';
  const d6 = s.ipv6.method === 'dhcp';
  net.lines.unshift(`DHCP=${d4 && d6 ? 'yes' : d4 ? 'ipv4' : d6 ? 'ipv6' : 'no'}`);
  if (s.ipv6.method === 'static' || s.ipv6.method === 'disabled') net.lines.push('IPv6AcceptRA=no');
  for (const a of [...(s.ipv4.method === 'static' ? s.ipv4.addresses : []), ...(s.ipv6.method === 'static' ? s.ipv6.addresses : [])]) net.lines.push(`Address=${a}`);
  if (s.ipv4.method === 'static' && s.ipv4.gateway) net.lines.push(`Gateway=${s.ipv4.gateway}`);
  for (const d of s.dns) net.lines.push(`DNS=${d}`);
  net.lines.push('');
  for (const r of s.routes) secs.push({ name: 'Route', lines: [`Destination=${r.to}`, `Gateway=${r.via}`, ...(r.metric != null ? [`Metric=${r.metric}`] : []), ''] });
  let link = secs.find((x) => x.name === 'Link');
  if (s.mtu && !link) secs.push((link = { name: 'Link', lines: [] }));
  if (link) {
    link.lines = link.lines.filter((l) => !/^\s*MTUBytes\s*=/.test(l));
    if (s.mtu) link.lines.unshift(`MTUBytes=${s.mtu}`);
  }
  return renderIni(secs);
}

/** The .network file networkd applied to the link (`networkctl status`). */
async function networkFile(name: string): Promise<string | null> {
  const r = await hostCmd(['networkctl', 'status', '--no-pager', '--lines=0', name]);
  const f = /Network File:\s*(\S+)/.exec(r.out)?.[1];
  return f && f !== 'n/a' ? f : null;
}

const APPLY = (name: string) => `networkctl reload 2>/dev/null || systemctl restart systemd-networkd; networkctl reconfigure ${name} 2>/dev/null || true`;
const DIR = '/etc/systemd/network';
const ours = (name: string) => `${DIR}/05-servix-${name}.network`;
const portFile = (port: string) => `${DIR}/00-servix-port-${port}.network`;

export const networkdDriver: NetDriver = {
  name: 'systemd-networkd',
  async read(iface: NetInterface) {
    const f = await networkFile(iface.name);
    if (!f) return null;
    return { ...fromNetworkFile((await hostRead(f)) ?? ''), source: f };
  },
  async write(iface, s): Promise<ChangePlan> {
    const f = await networkFile(iface.name);
    // Edit a file in /etc in place; anything else (a /usr/lib or /run default that
    // may match many links) is left alone and a file just for this link takes over.
    const target = f?.startsWith(`${DIR}/`) ? f : ours(iface.name);
    const base = f?.startsWith(`${DIR}/`) ? ((await hostRead(f)) ?? '') : '';
    return {
      files: [target],
      run: async () => {
        await hostCmd(['mkdir', '-p', DIR]);
        await hostWrite(target, toNetworkFile(base, iface.name, s));
      },
      apply: APPLY(iface.name),
    };
  },
  async addVlan(v: NewVlan): Promise<ChangePlan> {
    const parentFile = await networkFile(v.parent);
    if (!parentFile) throw new AgentError(422, 'UNSUPPORTED', `${v.parent} is not configured by systemd-networkd, so a VLAN can't be attached to it`);
    const netdev = `${DIR}/05-servix-${v.name}.netdev`;
    const dropIn = `${DIR}/${posix.basename(parentFile)}.d/servix-vlan-${v.name}.conf`;
    return {
      files: [netdev, ours(v.name), dropIn],
      run: async () => {
        await hostCmd(['mkdir', '-p', posix.dirname(dropIn)]);
        await hostWrite(netdev, `# Managed by Servix\n[NetDev]\nName=${v.name}\nKind=vlan\n\n[VLAN]\nId=${v.id}\n`);
        await hostWrite(ours(v.name), toNetworkFile('', v.name, v.settings));
        await hostWrite(dropIn, `# Managed by Servix\n[Network]\nVLAN=${v.name}\n`);
      },
      apply: `${APPLY(v.parent)}; networkctl reconfigure ${v.name} 2>/dev/null || true`,
      revert: `ip link delete ${v.name} 2>/dev/null; ${APPLY(v.parent)}`,
    };
  },
  async addGroup(g: NewGroup): Promise<ChangePlan> {
    const netdev = `${DIR}/05-servix-${g.name}.netdev`;
    const own = g.kind === 'bridge' ? `[Bridge]\nSTP=${g.stp ? 'yes' : 'no'}\n${g.stp ? '' : 'ForwardDelaySec=0\n'}` : `[Bond]\nMode=${g.mode}\nMIIMonitorSec=0.1\n`;
    return {
      files: [netdev, ours(g.name), ...g.ports.map(portFile)],
      run: async () => {
        await hostCmd(['mkdir', '-p', DIR]);
        await hostWrite(netdev, `# Managed by Servix\n[NetDev]\nName=${g.name}\nKind=${g.kind}\n\n${own}`);
        await hostWrite(ours(g.name), toNetworkFile('', g.name, g.settings));
        // "00-" sorts before whatever configured the port until now, which is left as it is and takes over again when the group is removed.
        for (const p of g.ports) await hostWrite(portFile(p), `# Managed by Servix: port of ${g.name}\n[Match]\nName=${p}\n\n[Network]\n${g.kind === 'bridge' ? 'Bridge' : 'Bond'}=${g.name}\n`);
      },
      apply: seq(APPLY(g.name), g.ports.map((p) => `ip addr flush dev ${p} scope global 2>/dev/null; networkctl reconfigure ${p} 2>/dev/null`), 'true'),
      revert: seq(`ip link delete ${g.name} 2>/dev/null`, APPLY(g.name), g.ports.map((p) => `networkctl reconfigure ${p} 2>/dev/null`), 'true'),
    };
  },
  async remove(iface): Promise<ChangePlan> {
    const r = await hostCmd(['sh', '-c', `ls -1 ${DIR}/05-servix-${iface.name}.netdev $(grep -lxE '(Bridge|Bond)=${iface.name}' ${DIR}/00-servix-port-*.network 2>/dev/null) ${DIR}/*.network.d/servix-vlan-${iface.name}.conf ${ours(iface.name)} 2>/dev/null`]);
    const files = r.out.split('\n').filter(Boolean);
    if (!files.some((f) => f.endsWith('.netdev'))) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} was not created here, so it can't be removed here`);
    // The ports of a bridge or bond go back to what configured them before.
    const ports = files.map((f) => /00-servix-port-(.+)\.network$/.exec(f)?.[1]).filter((p): p is string => !!p);
    const again = ports.map((p) => `networkctl reconfigure ${p} 2>/dev/null`).join('; ') || 'true';
    return { files, run: async () => void (await hostCmd(['rm', '-f', ...files])), apply: `ip link delete ${iface.name} 2>/dev/null; ${APPLY(iface.parent ?? iface.name)}; ${again}`, revert: `${APPLY(iface.parent ?? iface.name)}; networkctl reconfigure ${iface.name} 2>/dev/null; ${again}` };
  },
};

export const networkdActive = async () => (await hostCmd(['systemctl', 'is-active', '--quiet', 'systemd-networkd'])).code === 0;
