// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseResolvConf, parseResolvectl } from '../src/settings/dns/resolver.js';
import { checkDnsInput, rewriteResolvConf } from '../src/settings/dns/write-dns.js';
import { findStanzas, fromStanzas, renderStanzas, replaceStanzas } from '../src/settings/network/backends/ifupdown.js';
import { defNames, fromNetdef, toNetdef } from '../src/settings/network/backends/netplan.js';
import { fromNmProps, nmModArgs, parseNmRoutes, splitTerse } from '../src/settings/network/backends/network-manager.js';
import { fromNetworkFile, toNetworkFile } from '../src/settings/network/backends/networkd.js';
import { maskToPrefix, prefixToMask, seq } from '../src/settings/network/backends/types.js';
import { fromNetworkCfg, toNetworkCfg } from '../src/settings/network/backends/unraid.js';
import { fromIfcfg, groupIfcfg, ifcfgKind, toIfcfg, vlanIfcfg } from '../src/settings/network/backends/wicked.js';
import { checkSettings, inSubnet } from '../src/settings/network/config.js';
import { pingSummary } from '../src/settings/network/diagnostics.js';
import { managedBy, parseLinks, parseSysExtras, type IpLink } from '../src/settings/network/links.js';
import { parseRoutes } from '../src/settings/network/route-table.js';
import { cfgIndex, cfgVars, setCfgVar } from '../src/settings/network/unraid-cfg.js';
import { vlanName } from '../src/settings/network/vlan.js';
import { shellVars } from '../src/settings/shell-vars.js';

const STATIC = { ipv4: { method: 'static' as const, addresses: ['192.168.1.10/24'], gateway: '192.168.1.1' }, ipv6: { method: 'auto' as const, addresses: [] }, dns: ['1.1.1.1', '8.8.8.8'], mtu: 9000, routes: [{ to: '10.0.0.0/8', via: '192.168.1.254', metric: 50 }] };
const DHCP = { ipv4: { method: 'dhcp' as const, addresses: [], gateway: null }, ipv6: { method: 'auto' as const, addresses: [] }, dns: [], mtu: null, routes: [] };

describe('interfaces', () => {
  const links: IpLink[] = [
    { ifname: 'lo', mtu: 65536, link_type: 'loopback', flags: ['LOOPBACK', 'UP'], operstate: 'UNKNOWN', address: '00:00:00:00:00:00', addr_info: [{ family: 'inet', local: '127.0.0.1', prefixlen: 8, scope: 'host' }] },
    { ifname: 'eth0', mtu: 1500, link_type: 'ether', flags: ['BROADCAST', 'UP', 'LOWER_UP'], operstate: 'UP', address: '00:15:5d:12:34:56', addr_info: [{ family: 'inet', local: '192.168.1.100', prefixlen: 24, dynamic: true, valid_life_time: 3600 }], stats64: { rx: { bytes: 10, packets: 1, errors: 0, dropped: 0 }, tx: { bytes: 20, packets: 2, errors: 0, dropped: 0 } } },
    { ifname: 'wlan0', mtu: 1500, link_type: 'ether', flags: ['BROADCAST'], operstate: 'DOWN', address: '00:15:5d:12:34:57' },
    { ifname: 'docker0', mtu: 1500, link_type: 'ether', flags: ['UP'], operstate: 'DOWN', linkinfo: { info_kind: 'bridge' }, addr_info: [{ family: 'inet', local: '172.17.0.1', prefixlen: 16 }] },
    { ifname: 'eth0.10', mtu: 1500, link_type: 'ether', flags: ['UP', 'LOWER_UP'], operstate: 'UP', link: 'eth0', linkinfo: { info_kind: 'vlan', info_data: { id: 10 } } },
  ];
  const extras = parseSysExtras('eth0\t0\te1000e\t1000\tfull\t1\t1\nwlan0\t1\tiwlwifi\t\t\t0\t1\n');
  const out = parseLinks(links, extras, new Map([['eth0', 'Intel I219-V']]));
  it('classifies kinds and labels', () => {
    expect(out.map((i) => [i.name, i.kind, i.typeLabel])).toEqual([
      ['lo', 'loopback', 'Loopback'],
      ['eth0', 'ethernet', 'Ethernet'],
      ['wlan0', 'wifi', 'Wi-Fi'],
      ['docker0', 'bridge', 'Bridge'],
      ['eth0.10', 'vlan', 'VLAN 10'],
    ]);
  });
  it('reads addresses, speed, driver and owner', () => {
    const eth = out[1]!;
    expect(eth.ipv4[0]).toMatchObject({ cidr: '192.168.1.100/24', dynamic: true });
    expect([eth.speedMbps, eth.driver, eth.model, eth.mac, eth.state, eth.carrier]).toEqual([1000, 'e1000e', 'Intel I219-V', '00:15:5D:12:34:56', 'up', true]);
    expect(out[3]!.managedBy).toBe('Docker');
    expect(out[4]).toMatchObject({ parent: 'eth0', vlanId: 10 });
    expect(managedBy('virbr0', 'bridge')).toBe('libvirt');
    expect(managedBy('br0', 'bridge')).toBeNull();
  });
  it('routes', () => {
    const r = parseRoutes('[{"dst":"default","gateway":"192.168.1.1","dev":"eth0","protocol":"dhcp","metric":100},{"dst":"192.168.1.0/24","dev":"eth0","protocol":"kernel","scope":"link"},{"type":"multicast","dst":"ff00::/8","dev":"eth0"}]', 4);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ destination: 'default', gateway: '192.168.1.1', metric: 100 });
    expect(parseRoutes('[{"dst":"fe80::/64","dev":"eth0"},{"dst":"2001:db8::/64","dev":"eth0"}]', 6).map((x) => x.destination)).toEqual(['2001:db8::/64']);
  });
});

describe('address helpers and validation', () => {
  it('masks', () => {
    expect(prefixToMask(24)).toBe('255.255.255.0');
    expect(prefixToMask(0)).toBe('0.0.0.0');
    expect(prefixToMask(32)).toBe('255.255.255.255');
    expect(maskToPrefix('255.255.240.0')).toBe(20);
    expect(inSubnet('192.168.1.1', '192.168.1.10/24')).toBe(true);
    expect(inSubnet('192.168.2.1', '192.168.1.10/24')).toBe(false);
  });
  it('checks settings', () => {
    expect(checkSettings(STATIC as unknown as Record<string, unknown>)).toEqual(STATIC);
    expect(() => checkSettings({ ...STATIC, ipv4: { method: 'static', addresses: ['192.168.1.10'], gateway: null } })).toThrow(/prefix/);
    expect(() => checkSettings({ ...STATIC, ipv4: { method: 'static', addresses: ['192.168.1.10/24'], gateway: '10.0.0.1' } })).toThrow(/subnet/);
    expect(() => checkSettings({ ...STATIC, mtu: 100 })).toThrow(/MTU/);
    expect(checkSettings({ ...DHCP, ipv4: { method: 'dhcp', addresses: ['1.2.3.4/8'], gateway: '1.1.1.1' } }).ipv4).toEqual({ method: 'dhcp', addresses: [], gateway: null });
    expect(vlanName('eth0', 10)).toBe('eth0.10');
    expect(vlanName('enx00e04c680001', 10)).toBe('vlan10');
  });
});

describe('netplan', () => {
  const def = { dhcp4: false, addresses: ['192.168.1.5/24', '2001:db8::5/64'], routes: [{ to: 'default', via: '192.168.1.1' }, { to: '::/0', via: '2001:db8::1' }, { to: '10.0.0.0/8', via: '192.168.1.254', metric: 5 }], nameservers: { addresses: ['1.1.1.1'], search: ['lan'] }, mtu: 1500, optional: true };
  it('reads', () => {
    expect(fromNetdef(def)).toEqual({ ipv4: { method: 'static', addresses: ['192.168.1.5/24'], gateway: '192.168.1.1' }, ipv6: { method: 'static', addresses: ['2001:db8::5/64'] }, dns: ['1.1.1.1'], mtu: 1500, routes: [{ to: '10.0.0.0/8', via: '192.168.1.254', metric: 5 }] });
    expect(fromNetdef({ dhcp4: true, gateway4: '10.0.0.1' }).ipv4).toEqual({ method: 'dhcp', addresses: [], gateway: '10.0.0.1' });
  });
  it('writes, keeping unmanaged keys and IPv6 routes', () => {
    const d = toNetdef(def, DHCP);
    expect(d).toEqual({ optional: true, dhcp4: true, routes: [{ to: '::/0', via: '2001:db8::1' }], nameservers: { search: ['lan'] } });
    expect(toNetdef({ 'set-name': 'eth0', match: { macaddress: 'aa' } }, STATIC)).toMatchObject({ 'set-name': 'eth0', dhcp4: false, addresses: ['192.168.1.10/24'], routes: [{ to: 'default', via: '192.168.1.1' }, { to: '10.0.0.0/8', via: '192.168.1.254', metric: 50 }], nameservers: { addresses: ['1.1.1.1', '8.8.8.8'] }, mtu: 9000 });
  });
  it('finds netdefs by key or set-name', () => {
    expect(defNames({}, 'eth0', 'eth0')).toBe(true);
    expect(defNames({ match: { macaddress: 'x' }, 'set-name': 'lan0' }, 'id0', 'lan0')).toBe(true);
    expect(defNames({ match: { name: 'en*' } }, 'eth0', 'eth0')).toBe(false);
  });
});

describe('NetworkManager', () => {
  it('parses terse output and properties', () => {
    expect(splitTerse('Wired connection 1:abc:802-3-ethernet:eth0:/etc/NetworkManager/system-connections/a\\:b.nmconnection')).toEqual(['Wired connection 1', 'abc', '802-3-ethernet', 'eth0', '/etc/NetworkManager/system-connections/a:b.nmconnection']);
    const s = fromNmProps({ 'ipv4.method': 'manual', 'ipv4.addresses': '192.168.1.5/24, 10.0.0.2/8', 'ipv4.gateway': '192.168.1.1', 'ipv4.dns': '1.1.1.1,8.8.8.8', 'ipv4.routes': '10.1.0.0/16 192.168.1.254 100', 'ipv6.method': 'ignore', '802-3-ethernet.mtu': 'auto' });
    expect(s).toEqual({ ipv4: { method: 'static', addresses: ['192.168.1.5/24', '10.0.0.2/8'], gateway: '192.168.1.1' }, ipv6: { method: 'disabled', addresses: [] }, dns: ['1.1.1.1', '8.8.8.8'], mtu: null, routes: [{ to: '10.1.0.0/16', via: '192.168.1.254', metric: 100 }] });
    expect(parseNmRoutes('{ ip = 10.1.0.0/16, nh = 192.168.1.254, mt = 7 }; { ip = 10.2.0.0/16, nh = 192.168.1.253 }')).toEqual([
      { to: '10.1.0.0/16', via: '192.168.1.254', metric: 7 },
      { to: '10.2.0.0/16', via: '192.168.1.253', metric: null },
    ]);
  });
  it('builds modify arguments', () => {
    const a = nmModArgs(STATIC, '802-3-ethernet');
    const m = Object.fromEntries(a.reduce<[string, string][]>((acc, v, i) => (i % 2 ? acc : [...acc, [v, a[i + 1]!]]), []));
    expect(m).toMatchObject({ 'ipv4.method': 'manual', 'ipv4.addresses': '192.168.1.10/24', 'ipv4.gateway': '192.168.1.1', 'ipv4.dns': '1.1.1.1,8.8.8.8', 'ipv4.ignore-auto-dns': 'yes', 'ipv4.routes': '10.0.0.0/8 192.168.1.254 50', 'ipv6.method': 'auto', '802-3-ethernet.mtu': '9000' });
    expect(nmModArgs(DHCP, 'vlan')).toContain('auto');
  });
});

describe('systemd-networkd', () => {
  const file = '[Match]\nName=eth0\n\n[Network]\nDHCP=no\nAddress=192.168.1.5/24\nGateway=192.168.1.1\nDNS=1.1.1.1\nVLAN=eth0.10\n\n[Route]\nDestination=10.0.0.0/8\nGateway=192.168.1.254\nMetric=5\n\n[Link]\nMTUBytes=1400\n';
  it('reads', () => {
    expect(fromNetworkFile(file)).toEqual({ ipv4: { method: 'static', addresses: ['192.168.1.5/24'], gateway: '192.168.1.1' }, ipv6: { method: 'auto', addresses: [] }, dns: ['1.1.1.1'], mtu: 1400, routes: [{ to: '10.0.0.0/8', via: '192.168.1.254', metric: 5 }] });
  });
  it('rewrites, keeping Match and VLAN', () => {
    const out = toNetworkFile(file, 'eth0', DHCP);
    expect(out).toContain('[Match]\nName=eth0');
    expect(out).toContain('DHCP=ipv4');
    expect(out).toContain('VLAN=eth0.10');
    expect(out).not.toMatch(/Address=|Gateway=|\[Route\]|MTUBytes/);
    expect(fromNetworkFile(toNetworkFile('', 'eth1', STATIC))).toEqual(STATIC);
  });
});

describe('ifupdown', () => {
  const text = 'source /etc/network/interfaces.d/*\n\nauto lo\niface lo inet loopback\n\nallow-hotplug eth0\niface eth0 inet static\n    address 192.168.1.5\n    netmask 255.255.255.0\n    gateway 192.168.1.1\n    dns-nameservers 1.1.1.1 8.8.8.8\n    hwaddress ether 00:11:22:33:44:55\n    up ip route add 10.0.0.0/8 via 192.168.1.254 metric 5 dev eth0\n\niface eth0 inet6 auto\n\n# trailing\nauto eth1\niface eth1 inet dhcp\n';
  const st = findStanzas('/etc/network/interfaces', text, 'eth0');
  it('finds and reads stanzas', () => {
    expect(st.map((s) => [s.family, s.method])).toEqual([
      ['inet', 'static'],
      ['inet6', 'auto'],
    ]);
    expect(fromStanzas(st[0], st[1])).toEqual({ ipv4: { method: 'static', addresses: ['192.168.1.5/24'], gateway: '192.168.1.1' }, ipv6: { method: 'auto', addresses: [] }, dns: ['1.1.1.1', '8.8.8.8'], mtu: null, routes: [{ to: '10.0.0.0/8', via: '192.168.1.254', metric: 5 }] });
  });
  it('replaces stanzas in place, keeping other options', () => {
    const lines = renderStanzas('eth0', DHCP, st[0]!.options, st[1]!.options);
    const out = replaceStanzas(text, 'eth0', st, lines);
    expect(out).toContain('allow-hotplug eth0\niface eth0 inet dhcp\n    hwaddress ether 00:11:22:33:44:55\n\niface eth0 inet6 auto');
    expect(out).not.toMatch(/address 192|gateway|route add/);
    expect(out).toContain('auto eth1\niface eth1 inet dhcp');
    expect(out.match(/eth0/g)!.length).toBe(3);
    const added = replaceStanzas(text, 'eth2', [], renderStanzas('eth2', STATIC, [], null));
    expect(added.endsWith('auto eth2\niface eth2 inet static\n    address 192.168.1.10/24\n    gateway 192.168.1.1\n    dns-nameservers 1.1.1.1 8.8.8.8\n    mtu 9000\n    up ip route add 10.0.0.0/8 via 192.168.1.254 metric 50 dev eth2\n    down ip route del 10.0.0.0/8 via 192.168.1.254 metric 50 dev eth2\n')).toBe(true);
    const back = findStanzas('x', added, 'eth2');
    expect(fromStanzas(back[0], back[1])).toEqual(STATIC);
    // Further addresses are added when the link comes up: a stanza takes one `address`.
    const two = { ...STATIC, ipv4: { ...STATIC.ipv4, addresses: [...STATIC.ipv4.addresses, '10.9.9.9/24'] } };
    const lines2 = renderStanzas('eth2', two, [], null);
    expect(lines2.filter((l) => /^\s*address /.test(l))).toHaveLength(1);
    expect(lines2).toContain('    up ip -4 addr add 10.9.9.9/24 dev eth2');
    const back2 = findStanzas('f', replaceStanzas(text, 'eth2', [], lines2), 'eth2');
    expect(fromStanzas(back2[0], back2[1])).toEqual(two);
    // Saving again does not keep the old "up ip addr add" lines as unmanaged options.
    expect(renderStanzas('eth2', STATIC, back2[0]!.options, null).some((l) => l.includes('addr add'))).toBe(false);
  });
});

describe('wicked', () => {
  it('reads and writes ifcfg + ifroute', () => {
    const s = fromIfcfg("BOOTPROTO='static'\nSTARTMODE='auto'\nIPADDR='192.168.1.5/24'\nMTU='1500'\n", 'default 192.168.1.1 - eth0\n10.0.0.0/8 192.168.1.254 - eth0\n');
    expect(s).toEqual({ ipv4: { method: 'static', addresses: ['192.168.1.5/24'], gateway: '192.168.1.1' }, ipv6: { method: 'auto', addresses: [] }, dns: [], mtu: 1500, routes: [{ to: '10.0.0.0/8', via: '192.168.1.254', metric: null }] });
    const w = toIfcfg("BOOTPROTO='static'\nSTARTMODE='auto'\nIPADDR='192.168.1.5/24'\n", 'eth0', DHCP);
    expect(w.cfg).toContain('BOOTPROTO="dhcp4"');
    expect(w.cfg).toContain("STARTMODE='auto'");
    expect(w.cfg).not.toContain('IPADDR');
    expect(w.routes).toBe('');
  });

  it('writes a VLAN as its own ifcfg and tells VLANs, bridges and bonds from plain ports', () => {
    const v = vlanIfcfg({ name: 'eth0.30', parent: 'eth0', id: 30, settings: STATIC });
    expect(v.cfg).toContain("ETHERDEVICE='eth0'");
    expect(v.cfg).toContain("VLAN_ID='30'");
    expect(v.cfg).toContain('BOOTPROTO="static"');
    expect(v.routes).toContain('default 192.168.1.1 - eth0.30');
    expect(fromIfcfg(v.cfg, v.routes)).toMatchObject({ ipv4: { method: 'static', addresses: ['192.168.1.10/24'], gateway: '192.168.1.1' }, mtu: 9000 });
    expect(ifcfgKind(v.cfg)).toBe('vlan');
    expect(ifcfgKind("BRIDGE='yes'\nBRIDGE_PORTS='eth0'\n")).toBe('bridge');
    expect(ifcfgKind("BONDING_MASTER='yes'\n")).toBe('bond');
    expect(ifcfgKind("BOOTPROTO='dhcp'\nSTARTMODE='auto'\n")).toBeNull();
  });
});

describe('Unraid network.cfg', () => {
  const cfg = '# Generated settings:\r\nIFNAME[0]="br0"\r\nBRNAME[0]="br0"\r\nBRNICS[0]="eth0"\r\nPROTOCOL[0]="ipv4"\r\nUSE_DHCP[0]="yes"\r\nSYSNICS="1"\r\n';
  it('finds the interface and reads it', () => {
    const v = cfgVars(cfg);
    expect(cfgIndex(v, 'br0')).toBe(0);
    expect(cfgIndex(v, 'eth0')).toBeNull();
    expect(fromNetworkCfg(v, 0).ipv4.method).toBe('dhcp');
    expect(setCfgVar(cfg, 'DNS_SERVER1', '1.1.1.1')).toContain('\r\nDNS_SERVER1="1.1.1.1"\r\n');
  });
  it('writes static settings', () => {
    const out = toNetworkCfg(cfg, 0, { ...STATIC, ipv6: { method: 'disabled', addresses: [] }, routes: [] });
    const v = cfgVars(out);
    expect(v).toMatchObject({ 'USE_DHCP[0]': 'no', 'IPADDR[0]': '192.168.1.10', 'NETMASK[0]': '255.255.255.0', 'GATEWAY[0]': '192.168.1.1', 'PROTOCOL[0]': 'ipv4', 'MTU[0]': '9000', 'BRNICS[0]': 'eth0' });
    expect(out).toContain('\r\n');
    expect(fromNetworkCfg(v, 0).ipv4).toEqual(STATIC.ipv4);
  });
});

describe('DNS', () => {
  it('parses resolv.conf and resolvectl', () => {
    expect(parseResolvConf('# x\nnameserver 1.1.1.1\nnameserver 8.8.8.8 # g\nsearch lan example.com\noptions edns0 ndots:2\n')).toEqual({ nameservers: ['1.1.1.1', '8.8.8.8'], search: ['lan', 'example.com'], options: ['edns0', 'ndots:2'] });
    expect(parseResolvectl('Global: 1.1.1.1 9.9.9.9\nLink 2 (eth0): 192.168.1.1 fe80::1%eth0\nLink 3 (docker0):\n')).toEqual({ global: ['1.1.1.1', '9.9.9.9'], links: [{ iface: 'eth0', values: ['192.168.1.1', 'fe80::1%eth0'] }, { iface: 'docker0', values: [] }] });
  });
  it('validates and rewrites resolv.conf', () => {
    expect(() => checkDnsInput({ servers: ['1.1.1.1; rm -rf /'] })).toThrow(/not a valid/);
    expect(() => checkDnsInput({ searchDomains: ['bad domain'] })).toThrow();
    const d = checkDnsInput({ servers: ['1.1.1.1', '1.1.1.1', '2606:4700::1111'], searchDomains: ['lan'], options: ['ndots:2'] });
    expect(d.servers).toEqual(['1.1.1.1', '2606:4700::1111']);
    expect(rewriteResolvConf('# keep me\nnameserver 8.8.8.8\nsearch old\n', d)).toBe('# keep me\nsearch lan\nnameserver 1.1.1.1\nnameserver 2606:4700::1111\noptions ndots:2\n');
  });
  it('summarises ping output', () => {
    expect(pingSummary('4 packets transmitted, 4 received, 0% packet loss, time 3004ms\nrtt min/avg/max/mdev = 11.2/12.345/13.1/0.5 ms')).toEqual({ ok: true, summary: '4/4 replies, average 12.3 ms' });
    expect(pingSummary('4 packets transmitted, 0 packets received, 100% packet loss').ok).toBe(false);
  });
});

describe('bridges and bonds', () => {
  const settings = { ipv4: { method: 'static' as const, addresses: ['10.0.0.5/24'], gateway: '10.0.0.1' }, ipv6: { method: 'auto' as const, addresses: [] }, dns: [], mtu: null, routes: [] };
  it('writes a wicked bridge with its ports and no forwarding delay when spanning tree is off', () => {
    const { cfg, routes } = groupIfcfg({ kind: 'bridge', name: 'br0', ports: ['eth1', 'eth2'], stp: false, mode: 'active-backup', settings });
    expect(shellVars(cfg)).toMatchObject({ STARTMODE: 'auto', BRIDGE: 'yes', BRIDGE_PORTS: 'eth1 eth2', BRIDGE_STP: 'off', BRIDGE_FORWARDDELAY: '0', BOOTPROTO: 'static', IPADDR: '10.0.0.5/24' });
    expect(routes).toContain('default 10.0.0.1 - br0');
    expect(ifcfgKind(cfg)).toBe('bridge');
  });
  it('writes a wicked bond with one line per port and its mode', () => {
    const { cfg } = groupIfcfg({ kind: 'bond', name: 'bond0', ports: ['eth1', 'eth2'], stp: false, mode: '802.3ad', settings: { ...settings, ipv4: { method: 'dhcp', addresses: [], gateway: null } } });
    expect(shellVars(cfg)).toMatchObject({ BONDING_MASTER: 'yes', BONDING_SLAVE_0: 'eth1', BONDING_SLAVE_1: 'eth2', BONDING_MODULE_OPTS: 'mode=802.3ad miimon=100', BOOTPROTO: 'dhcp4' });
    expect(ifcfgKind(cfg)).toBe('bond');
  });
  it('chains shell commands and leaves the empty ones out (a bridge without ports)', () => {
    expect(seq('a', [], 'b')).toBe('a; b');
    expect(seq([], 'only')).toBe('only');
    expect(seq(['x', ''], ' ', ['y'])).toBe('x; y');
  });
});
