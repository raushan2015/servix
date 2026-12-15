// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface, StaticRoute } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { AgentError } from '../../../http.js';
import { hostRead, hostStat, hostWrite } from '../../../host-fs.js';
import { removeShellVar, setShellVar, shellVars } from '../../shell-vars.js';
import { isV6, maskToPrefix, sq, type ChangePlan, type IfaceSettings, type NetDriver, type NewGroup, type NewVlan, seq } from './types.js';

/**
 * SUSE's wicked (SLES, openSUSE Leap ≤15): /etc/sysconfig/network/ifcfg-<if>
 * for addresses, ifroute-<if> for its routes. DNS is system-wide (netconfig).
 */
const DIR = '/etc/sysconfig/network';
const ifcfg = (n: string) => `${DIR}/ifcfg-${n}`;
const ifroute = (n: string) => `${DIR}/ifroute-${n}`;

/** Settings from ifcfg + ifroute. Pure (tested). */
export function fromIfcfg(cfgText: string, routeText: string): IfaceSettings {
  const v = shellVars(cfgText);
  const proto = (v.BOOTPROTO ?? 'none').toLowerCase();
  const addrs = Object.entries(v)
    .filter(([k]) => /^IPADDR(_\w+)?$/.test(k))
    .map(([k, a]) => {
      if (!a || a.includes('/')) return a;
      const suffix = k.slice(6);
      const p = v[`PREFIXLEN${suffix}`] ?? v[`NETMASK${suffix}`];
      return `${a}/${p ? maskToPrefix(p) : isV6(a) ? 64 : 24}`;
    })
    .filter(Boolean);
  const rows = routeText.split('\n').map((l) => l.replace(/#.*/, '').trim().split(/\s+/)).filter((r) => r.length >= 2 && r[0]);
  const gw = rows.find((r) => r[0] === 'default' && !isV6(r[1]!))?.[1] ?? null;
  const mtu = Number(v.MTU);
  const metric = (r: string[]) => /metric\s+(\d+)/.exec(r.join(' '))?.[1];
  return {
    ipv4: { method: /^(dhcp4?|dhcp\+autoip)$/.test(proto) ? 'dhcp' : addrs.some((a) => !isV6(a)) ? 'static' : 'disabled', addresses: addrs.filter((a) => !isV6(a)), gateway: gw },
    ipv6: { method: proto === 'dhcp' || proto === 'dhcp6' ? 'dhcp' : addrs.some(isV6) ? 'static' : 'auto', addresses: addrs.filter(isV6) },
    dns: [],
    mtu: Number.isFinite(mtu) && mtu > 0 ? mtu : null,
    routes: rows.filter((r) => r[0] !== 'default' && !isV6(r[0]!) && r[1] && r[1] !== '-').map((r): StaticRoute => ({ to: r[0]!, via: r[1]!, metric: metric(r) ? Number(metric(r)) : null })),
  };
}

/** New ifcfg + ifroute text. Pure (tested). */
export function toIfcfg(cfgText: string, name: string, s: IfaceSettings): { cfg: string; routes: string } {
  let t = cfgText || `STARTMODE='auto'\n`;
  for (const k of Object.keys(shellVars(t))) if (/^(IPADDR|PREFIXLEN|NETMASK|LABEL)(_\w+)?$/.test(k)) t = removeShellVar(t, k);
  const d4 = s.ipv4.method === 'dhcp';
  const d6 = s.ipv6.method === 'dhcp';
  t = setShellVar(t, 'BOOTPROTO', d4 && d6 ? 'dhcp' : d4 ? 'dhcp4' : d6 ? 'dhcp6' : 'static');
  const addrs = [...(s.ipv4.method === 'static' ? s.ipv4.addresses : []), ...(s.ipv6.method === 'static' ? s.ipv6.addresses : [])];
  addrs.forEach((a, i) => (t = setShellVar(t, i ? `IPADDR_${i}` : 'IPADDR', a)));
  t = s.mtu ? setShellVar(t, 'MTU', String(s.mtu)) : removeShellVar(t, 'MTU');
  const routes = [...(s.ipv4.method === 'static' && s.ipv4.gateway ? [`default ${s.ipv4.gateway} - ${name}`] : []), ...s.routes.map((r) => `${r.to} ${r.via} - ${name}${r.metric != null ? ` metric ${r.metric}` : ''}`)];
  return { cfg: t, routes: routes.length ? `# Managed by Servix\n${routes.join('\n')}\n` : '' };
}

/** ifcfg + ifroute for a new VLAN: wicked builds the link from ETHERDEVICE and VLAN_ID. Pure (tested). */
export function vlanIfcfg(v: NewVlan): { cfg: string; routes: string } {
  return toIfcfg(`STARTMODE='auto'\nETHERDEVICE='${v.parent}'\nVLAN_ID='${v.id}'\n`, v.name, v.settings);
}

/** ifcfg + ifroute for a new bridge or bond. Pure (tested). */
export function groupIfcfg(g: NewGroup): { cfg: string; routes: string } {
  const own =
    g.kind === 'bridge'
      ? `BRIDGE='yes'\nBRIDGE_PORTS='${g.ports.join(' ')}'\nBRIDGE_STP='${g.stp ? 'on' : 'off'}'\nBRIDGE_FORWARDDELAY='${g.stp ? 15 : 0}'\n`
      : `BONDING_MASTER='yes'\n${g.ports.map((p, i) => `BONDING_SLAVE_${i}='${p}'\n`).join('')}BONDING_MODULE_OPTS='mode=${g.mode} miimon=100'\n`;
  return toIfcfg(`STARTMODE='auto'\n${own}`, g.name, g.settings);
}

/** What an ifcfg file defines beyond a plain port, or null. Pure (tested). */
export function ifcfgKind(cfgText: string): 'vlan' | 'bridge' | 'bond' | null {
  const v = shellVars(cfgText);
  if (v.ETHERDEVICE) return 'vlan';
  if ((v.BRIDGE ?? '').toLowerCase() === 'yes') return 'bridge';
  if ((v.BONDING_MASTER ?? '').toLowerCase() === 'yes') return 'bond';
  return null;
}

/**
 * Take an interface down and make wicked forget it. wicked's nanny keeps one
 * policy file per configured interface and acts on it later: a VLAN whose
 * ifcfg file was already deleted came back by itself as soon as its parent
 * had a link. The policy is found by the ifcfg file it was read from.
 */
export const forgetInterface = (name: string) =>
  `wicked ifdown ${sq(name)} >/dev/null 2>&1; ip link delete ${sq(name)} 2>/dev/null; f=$(grep -lF ${sq(`origin="compat:suse:${ifcfg(name)}"`)} /run/wicked/nanny/*.xml 2>/dev/null); if [ -n "$f" ]; then rm -f $f; systemctl try-restart wickedd-nanny 2>/dev/null; fi; true`;

export const wickedDriver: NetDriver = {
  name: 'wicked',
  async read(iface: NetInterface) {
    const cfg = await hostRead(ifcfg(iface.name));
    if (cfg == null) return null;
    return { ...fromIfcfg(cfg, (await hostRead(ifroute(iface.name))) ?? ''), source: ifcfg(iface.name) };
  },
  async write(iface, s): Promise<ChangePlan> {
    const n = toIfcfg((await hostRead(ifcfg(iface.name))) ?? '', iface.name, s);
    // wicked sets the IPv6 sysctls itself whenever it brings the interface up, so "disabled" has to be in its own file.
    const ifsysctl = `${DIR}/ifsysctl-${iface.name}`;
    return {
      files: [ifcfg(iface.name), ifroute(iface.name), ifsysctl],
      run: async () => {
        await hostWrite(ifcfg(iface.name), n.cfg);
        if (s.ipv6.method === 'disabled') await hostWrite(ifsysctl, '# Managed by Servix\nnet.ipv6.conf.$SYSCTL_IF.disable_ipv6 = 1\n');
        else await hostCmd(['rm', '-f', ifsysctl]);
        if (n.routes) await hostWrite(ifroute(iface.name), n.routes);
        else await hostCmd(['rm', '-f', ifroute(iface.name)]);
      },
      apply: `wicked ifreload ${iface.name}`,
    };
  },
  async addVlan(v: NewVlan): Promise<ChangePlan> {
    const n = vlanIfcfg(v);
    const ifsysctl = `${DIR}/ifsysctl-${v.name}`;
    return {
      files: [ifcfg(v.name), ifroute(v.name), ifsysctl],
      run: async () => {
        await hostWrite(ifcfg(v.name), n.cfg);
        if (n.routes) await hostWrite(ifroute(v.name), n.routes);
        // As for a port: wicked would switch IPv6 back on at the next boot without its own file.
        if (v.settings.ipv6.method === 'disabled') await hostWrite(ifsysctl, '# Managed by Servix\nnet.ipv6.conf.$SYSCTL_IF.disable_ipv6 = 1\n');
      },
      apply: `wicked ifup ${v.name}`,
      revert: forgetInterface(v.name),
    };
  },
  async addGroup(g: NewGroup): Promise<ChangePlan> {
    const n = groupIfcfg(g);
    const ifsysctl = `${DIR}/ifsysctl-${g.name}`;
    return {
      files: [ifcfg(g.name), ifroute(g.name), ifsysctl, ...g.ports.flatMap((p) => [ifcfg(p), ifroute(p)])],
      run: async () => {
        // A port is only brought up; its addresses and routes now belong to the group.
        for (const p of g.ports) {
          await hostWrite(ifcfg(p), `# Managed by Servix: port of ${g.name}\nSTARTMODE='${g.kind === 'bond' ? 'hotplug' : 'auto'}'\nBOOTPROTO='none'\n`);
          await hostCmd(['rm', '-f', ifroute(p)]);
        }
        await hostWrite(ifcfg(g.name), n.cfg);
        if (n.routes) await hostWrite(ifroute(g.name), n.routes);
        if (g.settings.ipv6.method === 'disabled') await hostWrite(ifsysctl, '# Managed by Servix\nnet.ipv6.conf.$SYSCTL_IF.disable_ipv6 = 1\n');
      },
      apply: seq(g.ports.map((p) => `wicked ifreload ${sq(p)}`), `wicked ifup ${sq(g.name)}`),
      revert: seq(forgetInterface(g.name), g.ports.map((p) => `wicked ifreload ${sq(p)}`), 'true'),
    };
  },
  async remove(iface): Promise<ChangePlan> {
    const cfg = await hostRead(ifcfg(iface.name));
    if (cfg == null || !ifcfgKind(cfg)) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} is not a VLAN, bridge or bond defined in ${DIR}`);
    const files = [ifcfg(iface.name), ifroute(iface.name), `${DIR}/ifsysctl-${iface.name}`];
    // wicked takes the ports of a bridge or bond down with it: they are brought up again as their own files say.
    const v = shellVars(cfg);
    const ports = [...(v.BRIDGE_PORTS ?? '').split(/\s+/), ...Object.entries(v).filter(([k]) => /^BONDING_SLAVE_?\d+$/.test(k)).map(([, p]) => p)].filter((p) => /^[A-Za-z0-9_.-]{1,15}$/.test(p));
    return {
      files,
      // The link is taken down while its file still says what it is; then the files go.
      run: async () => {
        await hostCmd(['wicked', 'ifdown', iface.name], 60_000);
        await hostCmd(['rm', '-f', ...files]);
      },
      apply: seq(forgetInterface(iface.name), ports.map((p) => `wicked ifup ${sq(p)} >/dev/null 2>&1`), 'true'),
      revert: `wicked ifup ${iface.name}`,
    };
  },
};

export const wickedActive = async () => !!(await hostStat(DIR)) && (await hostCmd(['systemctl', 'is-active', '--quiet', 'wicked'])).code === 0;
