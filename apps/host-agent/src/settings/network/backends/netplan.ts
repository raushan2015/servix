// Author: RAUSHAN KUMAR CHAUDHARY
import { posix } from 'node:path';
import type { NetInterface, StaticRoute } from '@servix/types';
import { isMap, parseDocument, type Document } from 'yaml';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWrite } from '../../../host-fs.js';
import { AgentError } from '../../../http.js';
import { isV6, type ChangePlan, type IfaceSettings, type NetDriver, type NewGroup, type NewVlan } from './types.js';

/**
 * Ubuntu's netplan: YAML in /etc/netplan (shadowing same-named files in /run
 * and /lib), rendered to systemd-networkd or NetworkManager by `netplan apply`.
 * The file that defines an interface is edited in place, so there is never a
 * second file whose lists would merge with ours.
 */
const DIRS = ['/lib/netplan', '/usr/lib/netplan', '/run/netplan', '/etc/netplan'];
const TYPES = ['ethernets', 'wifis', 'bridges', 'bonds', 'vlans', 'modems', 'tunnels', 'vrfs', 'dummy-devices', 'virtual-ethernets'];
const MANAGED = ['addresses', 'dhcp4', 'dhcp6', 'gateway4', 'gateway6', 'routes', 'nameservers', 'mtu', 'accept-ra'];
export const SERVIX_FILE = '/etc/netplan/90-servix.yaml';

type Def = Record<string, unknown>;
interface NpFile {
  path: string;
  doc: Document;
  /** Indentation the file uses (kept when it is rewritten). */
  indent: number;
}
interface Found {
  file: NpFile;
  type: string;
  id: string;
}

/** Effective netplan files in the order netplan reads them. */
async function netplanFiles(): Promise<NpFile[]> {
  const r = await hostCmd(['sh', '-c', `for d in ${DIRS.join(' ')}; do ls -1 "$d"/*.yaml 2>/dev/null; done`]);
  const byName = new Map<string, string>();
  for (const p of r.out.split('\n').filter(Boolean)) byName.set(posix.basename(p), p);
  const files: NpFile[] = [];
  for (const name of [...byName.keys()].sort()) {
    const path = byName.get(name)!;
    const text = (await hostRead(path)) ?? '';
    files.push({ path, doc: parseDocument(text), indent: /^( +)\S/m.exec(text)?.[1]?.length ?? 2 });
  }
  return files;
}

/** Netdef ids that name this interface: the key itself, or a match/set-name for it. Pure (tested). */
export function defNames(def: Def, id: string, name: string): boolean {
  if (id === name && !def.match) return true;
  const m = def.match as { name?: string } | undefined;
  return def['set-name'] === name || m?.name === name;
}

function findDefs(files: NpFile[], name: string): Found[] {
  const out: Found[] = [];
  for (const file of files)
    for (const type of TYPES) {
      const node = file.doc.getIn(['network', type]);
      if (!isMap(node)) continue;
      for (const item of node.items) {
        const id = String((item.key as { value?: unknown })?.value ?? item.key);
        const def = (isMap(item.value) ? item.value.toJSON() : {}) as Def;
        if (defNames(def, id, name)) out.push({ file, type, id });
      }
    }
  return out;
}

const addrList = (d: Def) => ((d.addresses as unknown[]) ?? []).map((a) => (typeof a === 'string' ? a : Object.keys(a as object)[0]!));
const truthy = (v: unknown) => v === true || v === 'true' || v === 'yes' || v === 'on';
const isDefault = (to: unknown) => to === 'default' || to === '0.0.0.0/0' || to === '::/0';

/** Settings from a netdef (merged in file order). Pure (tested). */
export function fromNetdef(d: Def): IfaceSettings {
  const addrs = addrList(d);
  const v4 = addrs.filter((a) => !isV6(a));
  const v6 = addrs.filter(isV6);
  const routes = (d.routes as { to?: string; via?: string; metric?: number }[]) ?? [];
  const def4 = routes.find((r) => isDefault(r.to) && r.via && !isV6(r.via));
  return {
    ipv4: { method: truthy(d.dhcp4) ? 'dhcp' : v4.length ? 'static' : 'disabled', addresses: v4, gateway: def4?.via ?? (d.gateway4 as string) ?? null },
    ipv6: { method: truthy(d.dhcp6) ? 'dhcp' : v6.length ? 'static' : d['accept-ra'] === false ? 'disabled' : 'auto', addresses: v6 },
    dns: ((d.nameservers as { addresses?: string[] })?.addresses ?? []).map(String),
    mtu: typeof d.mtu === 'number' ? d.mtu : null,
    routes: routes.filter((r) => r.to && r.via && !isDefault(r.to) && !isV6(r.to)).map((r): StaticRoute => ({ to: r.to!, via: r.via!, metric: r.metric ?? null })),
  };
}

/** A netdef with the managed keys replaced by `s` (others kept). Pure (tested). */
export function toNetdef(old: Def, s: IfaceSettings): Def {
  const d: Def = Object.fromEntries(Object.entries(old).filter(([k]) => !MANAGED.includes(k)));
  const oldRoutes = (old.routes as { to?: string; via?: string }[]) ?? [];
  d.dhcp4 = s.ipv4.method === 'dhcp';
  if (s.ipv6.method === 'dhcp') d.dhcp6 = true;
  if (s.ipv6.method === 'static' || s.ipv6.method === 'disabled') d['accept-ra'] = false;
  const addresses = [...(s.ipv4.method === 'static' ? s.ipv4.addresses : []), ...(s.ipv6.method === 'static' ? s.ipv6.addresses : [])];
  if (addresses.length) d.addresses = addresses;
  const routes: Def[] = [
    ...(s.ipv4.method === 'static' && s.ipv4.gateway ? [{ to: 'default', via: s.ipv4.gateway }] : []),
    ...s.routes.map((r) => ({ to: r.to, via: r.via, ...(r.metric != null ? { metric: r.metric } : {}) })),
    ...oldRoutes.filter((r) => (r.to && isV6(r.to)) || (isDefault(r.to) && r.via && isV6(r.via))),
  ];
  if (routes.length) d.routes = routes;
  const ns = { ...((old.nameservers as Def) ?? {}) };
  delete ns.addresses;
  if (s.dns.length) ns.addresses = s.dns;
  if (Object.keys(ns).length) d.nameservers = ns;
  if (s.mtu) d.mtu = s.mtu;
  return d;
}

function mergedDef(found: Found[]): Def {
  return found.reduce<Def>((acc, f) => ({ ...acc, ...((f.file.doc.getIn(['network', f.type, f.id]) as { toJSON(): Def } | undefined)?.toJSON() ?? {}) }), {});
}

/** Writable copy: a file under /lib or /run is shadowed by one with the same name in /etc. */
const etcPath = (p: string) => (p.startsWith('/etc/') ? p : `/etc/netplan/${posix.basename(p)}`);

const write = (f: NpFile, path = etcPath(f.path)) => hostWrite(path, f.doc.toString({ indent: f.indent }), '600');

const APPLY = 'netplan generate && netplan apply';

export const netplanDriver: NetDriver = {
  name: 'netplan',
  async read(iface: NetInterface) {
    const found = findDefs(await netplanFiles(), iface.name);
    if (!found.length) return null;
    return { ...fromNetdef(mergedDef(found)), source: found[found.length - 1]!.file.path };
  },
  async write(iface, s): Promise<ChangePlan> {
    const files = await netplanFiles();
    const found = findDefs(files, iface.name);
    if (!found.length) {
      if (iface.kind !== 'ethernet') throw new AgentError(422, 'UNSUPPORTED', `${iface.name} is not in netplan's configuration; only Ethernet ports can be added here`);
      const f = files.find((x) => x.path === SERVIX_FILE) ?? { path: SERVIX_FILE, doc: parseDocument('network:\n  version: 2\n'), indent: 2 };
      return {
        files: [SERVIX_FILE],
        run: async () => {
          f.doc.setIn(['network', 'ethernets', iface.name], f.doc.createNode(toNetdef({}, s)));
          await write(f);
        },
        apply: APPLY,
      };
    }
    const last = found[found.length - 1]!;
    const merged = mergedDef(found);
    const touched = [...new Set(found.map((f) => etcPath(f.file.path)))];
    return {
      files: touched,
      run: async () => {
        for (const f of found) {
          const path = [ 'network', f.type, f.id ];
          if (f === last) f.file.doc.setIn(path, f.file.doc.createNode(toNetdef(merged, s)));
          else for (const k of MANAGED) f.file.doc.deleteIn([...path, k]);
        }
        for (const f of new Set(found.map((x) => x.file))) await write(f);
      },
      apply: APPLY,
    };
  },
  async addVlan(v: NewVlan): Promise<ChangePlan> {
    const files = await netplanFiles();
    const parent = findDefs(files, v.parent).pop();
    if (!parent) throw new AgentError(422, 'UNSUPPORTED', `${v.parent} is not in netplan's configuration, so a VLAN can't be attached to it`);
    const f = files.find((x) => x.path === SERVIX_FILE) ?? { path: SERVIX_FILE, doc: parseDocument('network:\n  version: 2\n'), indent: 2 };
    return {
      files: [SERVIX_FILE],
      run: async () => {
        f.doc.setIn(['network', 'vlans', v.name], f.doc.createNode({ id: v.id, link: parent.id, ...toNetdef({}, v.settings) }));
        await write(f);
      },
      apply: APPLY,
      revert: `${APPLY}; ip link delete ${v.name} 2>/dev/null || true`,
    };
  },
  async addGroup(g: NewGroup): Promise<ChangePlan> {
    const files = await netplanFiles();
    const f = files.find((x) => x.path === SERVIX_FILE) ?? { path: SERVIX_FILE, doc: parseDocument('network:\n  version: 2\n'), indent: 2 };
    const ports = g.ports.map((name) => ({ name, found: findDefs(files, name) }));
    const touched = new Set<NpFile>([f, ...ports.flatMap((p) => p.found.map((x) => x.file))]);
    const own = g.kind === 'bridge' ? { stp: g.stp, ...(g.stp ? {} : { 'forward-delay': 0 }) } : { mode: g.mode, 'mii-monitor-interval': 100 };
    return {
      files: [...new Set([...touched].map((x) => etcPath(x.path)))],
      run: async () => {
        for (const p of ports) {
          // A port keeps its definition (netplan needs one) without the addresses, which move to the group.
          for (const d of p.found) for (const k of MANAGED) d.file.doc.deleteIn(['network', d.type, d.id, k]);
          if (!p.found.length) f.doc.setIn(['network', 'ethernets', p.name], f.doc.createNode({}));
        }
        f.doc.setIn(['network', g.kind === 'bridge' ? 'bridges' : 'bonds', g.name], f.doc.createNode({ interfaces: ports.map((p) => p.found[p.found.length - 1]?.id ?? p.name), parameters: own, ...toNetdef({}, g.settings) }));
        for (const x of touched) await write(x);
      },
      apply: APPLY,
      revert: `ip link delete ${g.name} 2>/dev/null; ${APPLY}`,
    };
  },
  async remove(iface): Promise<ChangePlan> {
    const found = findDefs(await netplanFiles(), iface.name).filter((f) => f.type === 'vlans' || f.type === 'bridges' || f.type === 'bonds');
    if (!found.length) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} is not a VLAN, bridge or bond defined in netplan`);
    return {
      files: [...new Set(found.map((f) => etcPath(f.file.path)))],
      run: async () => {
        for (const f of found) f.file.doc.deleteIn(['network', f.type, f.id]);
        for (const f of new Set(found.map((x) => x.file))) await write(f);
      },
      // netplan apply leaves virtual devices it no longer knows about.
      apply: `${APPLY}; ip link delete ${iface.name} 2>/dev/null || true`,
      revert: APPLY,
    };
  },
};

/** netplan is in charge when its tool exists and some YAML is present. */
export async function netplanPresent(): Promise<boolean> {
  const r = await hostCmd(['sh', '-c', `command -v netplan >/dev/null && ls ${DIRS.map((d) => `${d}/*.yaml`).join(' ')} 2>/dev/null | head -1`]);
  return r.code === 0 && !!r.out.trim();
}
