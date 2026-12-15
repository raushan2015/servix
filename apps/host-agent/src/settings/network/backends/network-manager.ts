// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface, StaticRoute } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { AgentError } from '../../../http.js';
import { isV6, sq, type ChangePlan, type IfaceSettings, type NetDriver, type NewGroup, type NewVlan, seq } from './types.js';

/**
 * NetworkManager (Fedora, RHEL/Rocky/Alma 8+, openSUSE, Arch/Mint desktops,
 * Ubuntu Desktop…) through nmcli. The connection's keyfile / ifcfg file is
 * what the rollback restores.
 */

/** Split nmcli terse output on unescaped colons. Pure (tested). */
export function splitTerse(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '\\' && i + 1 < line.length) cur += line[++i];
    else if (c === ':') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

interface NmConn {
  name: string;
  uuid: string;
  type: string;
  device: string;
  filename: string;
}

async function connections(): Promise<NmConn[]> {
  const r = await hostCmd(['nmcli', '-t', '-f', 'NAME,UUID,TYPE,DEVICE,FILENAME', 'connection', 'show']);
  return r.out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [name = '', uuid = '', type = '', device = '', filename = ''] = splitTerse(l);
      return { name, uuid, type, device, filename };
    });
}

/** The connection active on the device, else a saved one bound to its name. */
async function connectionFor(name: string): Promise<NmConn | null> {
  const all = await connections();
  const active = all.find((c) => c.device === name);
  if (active) return active;
  for (const c of all) {
    const r = await hostCmd(['nmcli', '-g', 'connection.interface-name', 'connection', 'show', c.uuid]);
    if (r.out.trim() === name) return c;
  }
  return null;
}

/** "key:value" lines of `nmcli -t -f … connection show`. Pure (tested). */
export function parseNmProps(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 1).trim();
  }
  return out;
}

const list = (v: string | undefined) => (v && v !== '--' ? v.split(/\s*,\s*/).filter(Boolean) : []);

/** "192.168.2.0/24 192.168.1.1 100" and "{ ip = 192.168.2.0/24, nh = 192.168.1.1, mt = 100 }" forms. Pure (tested). */
export function parseNmRoutes(v: string | undefined): StaticRoute[] {
  if (!v || v === '--') return [];
  const out: StaticRoute[] = [];
  for (const part of v.split(/\s*[,;]\s*(?=\{|\d)/)) {
    const to = /(\d{1,3}(?:\.\d{1,3}){3}\/\d+)/.exec(part)?.[1];
    const rest = part.replace(to ?? '', '');
    const via = /(\d{1,3}(?:\.\d{1,3}){3})(?!\/)/.exec(rest)?.[1];
    const metric = /(?:mt\s*=\s*|\s)(\d{1,6})\s*\}?\s*$/.exec(rest)?.[1];
    if (to && via) out.push({ to, via, metric: metric ? Number(metric) : null });
  }
  return out;
}

const PROPS = ['connection.type', 'ipv4.method', 'ipv4.addresses', 'ipv4.gateway', 'ipv4.dns', 'ipv4.routes', 'ipv6.method', 'ipv6.addresses', '802-3-ethernet.mtu', '802-11-wireless.mtu'];

/** Settings from connection properties. Pure (tested). */
export function fromNmProps(p: Record<string, string>): IfaceSettings {
  const m4 = p['ipv4.method'];
  const m6 = p['ipv6.method'];
  const mtu = Number(p['802-3-ethernet.mtu'] ?? p['802-11-wireless.mtu']);
  return {
    ipv4: { method: m4 === 'auto' ? 'dhcp' : m4 === 'manual' ? 'static' : m4 === 'disabled' ? 'disabled' : 'unknown', addresses: list(p['ipv4.addresses']), gateway: p['ipv4.gateway'] && p['ipv4.gateway'] !== '--' ? p['ipv4.gateway'] : null },
    ipv6: { method: m6 === 'auto' ? 'auto' : m6 === 'dhcp' ? 'dhcp' : m6 === 'manual' ? 'static' : m6 === 'disabled' || m6 === 'ignore' ? 'disabled' : 'unknown', addresses: list(p['ipv6.addresses']) },
    dns: list(p['ipv4.dns']).filter((a) => !isV6(a)),
    mtu: Number.isFinite(mtu) && mtu > 0 ? mtu : null,
    routes: parseNmRoutes(p['ipv4.routes']),
  };
}

/** `nmcli connection modify` arguments for the settings. Pure (tested). */
export function nmModArgs(s: IfaceSettings, type: string): string[] {
  const st4 = s.ipv4.method === 'static';
  const a = [
    'ipv4.method', st4 ? 'manual' : s.ipv4.method === 'disabled' ? 'disabled' : 'auto',
    'ipv4.addresses', st4 ? s.ipv4.addresses.join(',') : '',
    'ipv4.gateway', st4 && s.ipv4.gateway ? s.ipv4.gateway : '',
    'ipv4.dns', s.dns.join(','),
    'ipv4.ignore-auto-dns', s.dns.length ? 'yes' : 'no',
    'ipv4.routes', s.routes.map((r) => `${r.to} ${r.via}${r.metric != null ? ` ${r.metric}` : ''}`).join(','),
    // "ignore": NetworkManager leaves IPv6 alone, so the disable_ipv6 sysctl stays in force.
    'ipv6.method', s.ipv6.method === 'static' ? 'manual' : s.ipv6.method === 'dhcp' ? 'dhcp' : s.ipv6.method === 'disabled' ? 'ignore' : 'auto',
    'ipv6.addresses', s.ipv6.method === 'static' ? s.ipv6.addresses.join(',') : '',
  ];
  const mtuKey = type === '802-11-wireless' ? '802-11-wireless.mtu' : type === '802-3-ethernet' ? '802-3-ethernet.mtu' : null;
  if (mtuKey) a.push(mtuKey, s.mtu ? String(s.mtu) : 'auto');
  return a;
}

const upCmd = (uuid: string) => `nmcli connection up ${sq(uuid)}`;

export const nmDriver: NetDriver = {
  name: 'NetworkManager',
  async read(iface: NetInterface) {
    const c = await connectionFor(iface.name);
    if (!c) return null;
    const r = await hostCmd(['nmcli', '-t', '-f', PROPS.join(','), 'connection', 'show', c.uuid]);
    return { ...fromNmProps(parseNmProps(r.out)), source: c.filename || `NetworkManager connection "${c.name}"` };
  },
  async write(iface, s): Promise<ChangePlan> {
    let c = await connectionFor(iface.name);
    let created = false;
    if (!c) {
      if (iface.kind !== 'ethernet') throw new AgentError(422, 'UNSUPPORTED', `${iface.name} has no NetworkManager connection; only Ethernet ports can be set up here`);
      created = true;
    }
    const name = c?.name ?? `servix-${iface.name}`;
    return {
      files: c?.filename ? [c.filename] : [],
      run: async () => {
        if (created) {
          await hostCmdOk(['nmcli', 'connection', 'add', 'type', 'ethernet', 'con-name', name, 'ifname', iface.name], 30_000);
          c = (await connectionFor(iface.name)) ?? { name, uuid: name, type: '802-3-ethernet', device: '', filename: '' };
        }
        await hostCmdOk(['nmcli', 'connection', 'modify', c!.uuid, ...nmModArgs(s, c!.type)], 30_000);
      },
      get apply() {
        return upCmd(c?.uuid ?? name);
      },
      get revert() {
        return created ? `nmcli connection delete ${sq(c?.uuid ?? name)}` : `nmcli connection reload; ${upCmd(c!.uuid)}`;
      },
    };
  },
  async addVlan(v: NewVlan): Promise<ChangePlan> {
    return {
      files: [],
      run: async () => {
        await hostCmdOk(['nmcli', 'connection', 'add', 'type', 'vlan', 'con-name', v.name, 'ifname', v.name, 'dev', v.parent, 'id', String(v.id)], 30_000);
        await hostCmdOk(['nmcli', 'connection', 'modify', v.name, ...nmModArgs(v.settings, 'vlan')], 30_000);
      },
      apply: upCmd(v.name),
      revert: `nmcli connection delete ${sq(v.name)}`,
    };
  },
  async addGroup(g: NewGroup): Promise<ChangePlan> {
    // What each port runs on now: kept (its file is saved for the rollback) and brought up again if the change is undone.
    const old = (await Promise.all(g.ports.map((p) => connectionFor(p)))).filter((c): c is NmConn => !!c);
    const portCon = (p: string) => `${g.name}-port-${p}`;
    return {
      files: old.map((c) => c.filename).filter(Boolean),
      run: async () => {
        const own = g.kind === 'bridge' ? ['bridge.stp', g.stp ? 'yes' : 'no'] : ['bond.options', `mode=${g.mode},miimon=100`];
        await hostCmdOk(['nmcli', 'connection', 'add', 'type', g.kind, 'con-name', g.name, 'ifname', g.name, 'connection.autoconnect-slaves', '1', ...own], 30_000);
        await hostCmdOk(['nmcli', 'connection', 'modify', g.name, ...nmModArgs(g.settings, g.kind)], 30_000);
        // The port connections outrank what the ports had, so the group comes back whole after a restart.
        for (const p of g.ports) await hostCmdOk(['nmcli', 'connection', 'add', 'type', 'ethernet', 'con-name', portCon(p), 'ifname', p, 'master', g.name, 'slave-type', g.kind, 'connection.autoconnect-priority', '10'], 30_000);
      },
      apply: [...g.ports.map((p) => `nmcli --wait 30 connection up ${sq(portCon(p))}`), `nmcli --wait 60 connection up ${sq(g.name)}`].join(' && '),
      revert: seq([g.name, ...g.ports.map(portCon)].map((n) => `nmcli connection delete ${sq(n)} 2>/dev/null`), 'nmcli connection reload', old.map((c) => upCmd(c.uuid)), 'true'),
    };
  },
  async remove(iface): Promise<ChangePlan> {
    const c = await connectionFor(iface.name);
    if (!c || !['vlan', 'bridge', 'bond'].includes(c.type)) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} is not a VLAN, bridge or bond connection in NetworkManager`);
    // A bridge or bond goes with the connections that tie its ports to it; what each port had before takes over again.
    const ports: NmConn[] = [];
    const freed: { port: string; uuid: string }[] = [];
    if (c.type !== 'vlan') {
      const all = await connections();
      const detail = new Map<string, { master: string; ifname: string }>();
      for (const x of all) {
        const r = parseNmProps((await hostCmd(['nmcli', '-t', '-f', 'connection.master,connection.interface-name', 'connection', 'show', x.uuid])).out);
        detail.set(x.uuid, { master: r['connection.master'] ?? '', ifname: r['connection.interface-name'] ?? '' });
      }
      for (const x of all) if ([c.name, c.uuid, iface.name].includes(detail.get(x.uuid)!.master)) ports.push(x);
      for (const p of ports) {
        const port = detail.get(p.uuid)!.ifname || p.device;
        const before = all.find((x) => x.uuid !== p.uuid && !ports.includes(x) && detail.get(x.uuid)!.ifname === port);
        if (before) freed.push({ port, uuid: before.uuid });
      }
    }
    const gone = [c, ...ports];
    return {
      files: gone.map((x) => x.filename).filter(Boolean),
      run: async () => {
        for (const x of gone) await hostCmdOk(['nmcli', 'connection', 'delete', x.uuid], 30_000);
      },
      // A port whose old connection cannot come up right now (no DHCP answer yet) must not undo the removal: NetworkManager keeps trying.
      apply: seq(freed.map((f) => `nmcli --wait 15 connection up ${sq(f.uuid)} >/dev/null 2>&1`), 'true'),
      revert: seq('nmcli connection reload', [...ports, c].map((x) => upCmd(x.uuid))),
    };
  },
};

/** NetworkManager runs and manages the device (not "unmanaged"). */
export async function nmManages(name: string): Promise<boolean> {
  const r = await hostCmd(['nmcli', '-t', '-f', 'DEVICE,STATE', 'device', 'status']);
  if (r.code !== 0) return false;
  const row = r.out.split('\n').map(splitTerse).find(([d]) => d === name);
  return !!row && row[1] !== 'unmanaged';
}

export const nmRunning = async () => (await hostCmd(['nmcli', '-t', '-f', 'RUNNING', 'general'])).out.trim() === 'running';
