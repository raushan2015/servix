// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetAddress, NetInterface, NetKind } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';

interface IpAddrInfo {
  family: string;
  local: string;
  prefixlen: number;
  scope?: string;
  dynamic?: boolean;
  valid_life_time?: number;
}

export interface IpLink {
  ifname: string;
  flags?: string[];
  mtu: number;
  operstate?: string;
  link_type?: string;
  address?: string;
  master?: string;
  link?: string;
  linkinfo?: { info_kind?: string; info_slave_kind?: string; info_data?: { id?: number; protocol?: string } };
  addr_info?: IpAddrInfo[];
  stats64?: { rx: { bytes: number; packets: number; errors: number; dropped: number }; tx: { bytes: number; packets: number; errors: number; dropped: number } };
}

/** What sysfs adds per interface: Wi-Fi, driver, link speed, carrier, backed by hardware. */
export interface SysExtra {
  wireless: boolean;
  driver: string | null;
  speed: number | null;
  duplex: string | null;
  carrier: boolean;
  hardware: boolean;
}

const SYS_SCRIPT = `for d in /sys/class/net/*; do n=\${d##*/}; w=0; { [ -d "$d/wireless" ] || [ -e "$d/phy80211" ]; } && w=1; drv=; [ -e "$d/device/driver" ] && drv=$(basename "$(readlink "$d/device/driver")"); hw=0; [ -e "$d/device" ] && hw=1; printf '%s\\t%s\\t%s\\t%s\\t%s\\t%s\\t%s\\n' "$n" "$w" "$drv" "$(cat "$d/speed" 2>/dev/null)" "$(cat "$d/duplex" 2>/dev/null)" "$(cat "$d/carrier" 2>/dev/null)" "$hw"; done`;

export function parseSysExtras(text: string): Map<string, SysExtra> {
  const out = new Map<string, SysExtra>();
  for (const line of text.split('\n')) {
    const [n, w, drv, sp, du, car, hw] = line.split('\t');
    if (!n) continue;
    const speed = Number(sp);
    out.set(n, { wireless: w === '1', driver: drv || null, speed: Number.isFinite(speed) && speed > 0 ? speed : null, duplex: du && du !== 'unknown' ? du : null, carrier: car === '1', hardware: hw === '1' });
  }
  return out;
}

const KIND_LABEL: Record<string, string> = { bridge: 'Bridge', bond: 'Bond', vlan: 'VLAN', veth: 'veth', tun: 'TUN', tap: 'TAP', wireguard: 'WireGuard', vxlan: 'VXLAN', macvlan: 'macvlan', ipvlan: 'ipvlan', dummy: 'Dummy', ifb: 'IFB', gre: 'GRE', sit: 'SIT', ipip: 'IPIP', tailscale: 'Tailscale' };

/** Docker, libvirt, VPN and container plumbing: listed, but their owner configures them. */
export function managedBy(name: string, kind: string | undefined): string | null {
  if (name === 'docker0' || /^br-[0-9a-f]{12}$/.test(name) || (kind === 'veth' && /^veth/.test(name))) return 'Docker';
  if (/^virbr\d+(-nic)?$/.test(name) || /^vnet\d+$/.test(name)) return 'libvirt';
  if (/^(tailscale|ts)\d+$/.test(name)) return 'Tailscale';
  if (/^zt[a-z0-9]{8}$/.test(name)) return 'ZeroTier';
  if (kind === 'wireguard' || /^wg\d+$/.test(name)) return 'WireGuard';
  if (/^(cni|flannel|cali|vxlan\.calico|kube-|cilium_)/.test(name)) return 'Kubernetes';
  if (/^(lxcbr|lxdbr|incusbr)\d+$/.test(name)) return 'LXC';
  if (/^shim-br\d+/.test(name) || /^vhost\d+/.test(name)) return 'Unraid';
  return null;
}

function addr(a: IpAddrInfo): NetAddress {
  return { cidr: `${a.local}/${a.prefixlen}`, address: a.local, prefix: a.prefixlen, dynamic: a.dynamic === true || (a.valid_life_time != null && a.valid_life_time < 4294967295), scope: a.scope ?? 'global' };
}

/** Interfaces from `ip -j -d -s addr` plus sysfs. Pure (tested). */
export function parseLinks(links: IpLink[], extras: Map<string, SysExtra>, models: Map<string, string>): NetInterface[] {
  return links.map((l) => {
    const x = extras.get(l.ifname);
    const infoKind = l.linkinfo?.info_kind;
    const kind: NetKind =
      l.link_type === 'loopback'
        ? 'loopback'
        : x?.wireless
          ? 'wifi'
          : infoKind === 'bridge'
            ? 'bridge'
            : infoKind === 'bond'
              ? 'bond'
              : infoKind === 'vlan'
                ? 'vlan'
                : infoKind && ['tun', 'tap', 'wireguard', 'vxlan', 'gre', 'sit', 'ipip', 'gretap', 'ip6tnl'].includes(infoKind)
                  ? 'tunnel'
                  : infoKind
                    ? 'virtual'
                    : l.link_type === 'ether' && x?.hardware
                      ? 'ethernet'
                      : l.link_type === 'none'
                        ? 'tunnel'
                        : 'other';
    const vlanId = kind === 'vlan' ? (l.linkinfo?.info_data?.id ?? null) : null;
    const typeLabel = kind === 'loopback' ? 'Loopback' : kind === 'wifi' ? 'Wi-Fi' : kind === 'ethernet' ? 'Ethernet' : kind === 'vlan' ? `VLAN ${vlanId ?? ''}`.trim() : KIND_LABEL[infoKind ?? ''] ?? (infoKind || 'Other');
    const flags = l.flags ?? [];
    const op = (l.operstate ?? '').toLowerCase();
    const s = l.stats64;
    return {
      name: l.ifname,
      kind,
      typeLabel,
      state: op === 'up' ? 'up' : op === 'down' || op === 'lowerlayerdown' ? 'down' : op === 'dormant' ? 'dormant' : flags.includes('LOWER_UP') ? 'up' : 'unknown',
      adminUp: flags.includes('UP'),
      carrier: flags.includes('LOWER_UP') || !!x?.carrier,
      ipv4: (l.addr_info ?? []).filter((a) => a.family === 'inet').map(addr),
      ipv6: (l.addr_info ?? []).filter((a) => a.family === 'inet6').map(addr),
      mac: l.address && l.link_type !== 'loopback' && l.link_type !== 'none' ? l.address.toUpperCase() : null,
      mtu: l.mtu,
      speedMbps: x?.speed ?? null,
      duplex: x?.duplex ?? null,
      driver: x?.driver ?? null,
      model: models.get(l.ifname) ?? null,
      master: l.master ?? null,
      parent: kind === 'vlan' ? (l.link ?? null) : null,
      vlanId,
      managedBy: managedBy(l.ifname, infoKind),
      rxBytes: s?.rx.bytes ?? 0,
      txBytes: s?.tx.bytes ?? 0,
      rxPackets: s?.rx.packets ?? 0,
      txPackets: s?.tx.packets ?? 0,
      rxErrors: s?.rx.errors ?? 0,
      txErrors: s?.tx.errors ?? 0,
      rxDropped: s?.rx.dropped ?? 0,
      txDropped: s?.tx.dropped ?? 0,
      rxRate: null,
      txRate: null,
    };
  });
}

const models = new Map<string, string>();

/** Hardware names from udev's PCI/USB database (they never change, so read once). */
async function loadModels(names: string[]) {
  for (const n of names.filter((x) => !models.has(x))) {
    const r = await hostCmd(['udevadm', 'info', '-q', 'property', '-p', `/sys/class/net/${n}`], 5000);
    const p = Object.fromEntries(r.out.split('\n').map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    const model = p.ID_MODEL_FROM_DATABASE || p.ID_MODEL_ENC?.replace(/\\x20/g, ' ').trim() || '';
    const vendor = p.ID_VENDOR_FROM_DATABASE || '';
    const name = model && vendor && !model.toLowerCase().includes(vendor.split(' ')[0]!.toLowerCase()) ? `${vendor.replace(/ (Corporation|Corp\.|Inc\.|Co\., Ltd\.?)$/, '')} ${model}` : model;
    models.set(n, name);
  }
}

export async function rawLinks(): Promise<IpLink[]> {
  const r = await hostCmd(['ip', '-j', '-d', '-s', 'addr', 'show'], 15_000);
  try {
    return JSON.parse(r.out || '[]') as IpLink[];
  } catch {
    return [];
  }
}

export async function listInterfaces(): Promise<NetInterface[]> {
  const [links, sys] = await Promise.all([rawLinks(), hostCmd(['sh', '-c', SYS_SCRIPT], 15_000)]);
  const extras = parseSysExtras(sys.out);
  await loadModels([...extras].filter(([, x]) => x.hardware).map(([n]) => n));
  return parseLinks(links, extras, new Map([...models].filter(([, v]) => v)));
}

/** A safe interface name (kernel limit 15 chars). */
export const IFNAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,14}$/;
