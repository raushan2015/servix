// Author: RAUSHAN KUMAR CHAUDHARY
import { hostname } from 'node:os';
import { hostCmd } from '../../host-cmd.js';
import { dnsSettings } from '../dns/resolver.js';
import { primaryBackend } from './backends/detect.js';

const SECTIONS: [string, string][] = [
  ['Interfaces', 'ip -d -s address 2>/dev/null || ifconfig -a'],
  ['Routes (IPv4)', 'ip -4 route show table all 2>/dev/null | grep -v "^local\\|^broadcast" || route -n'],
  ['Routes (IPv6)', 'ip -6 route 2>/dev/null'],
  ['Policy rules', 'ip rule 2>/dev/null'],
  ['Neighbours (ARP/NDP)', 'ip neigh 2>/dev/null | head -n 100'],
  ['Link details', 'for d in /sys/class/net/*; do n=${d##*/}; [ -e "$d/device" ] || continue; echo "-- $n"; ethtool "$n" 2>/dev/null | grep -E "Speed|Duplex|Link detected|Auto-negotiation"; ethtool -i "$n" 2>/dev/null | grep -E "^driver|^version|^firmware"; done'],
  ['resolv.conf', 'cat /etc/resolv.conf'],
  ['Resolver status', 'resolvectl status 2>/dev/null | head -n 60 || nmcli dev show 2>/dev/null | grep DNS || echo "(no resolver service)"'],
  ['Listening sockets', 'ss -tulpn 2>/dev/null | head -n 80 || netstat -tulpn 2>/dev/null | head -n 80'],
  ['Firewall (summary)', 'nft list ruleset 2>/dev/null | grep -cE "^\\s+(ip|tcp|udp|ct|iif|oif|meta)" | sed "s/^/nftables rules: /"; iptables -S 2>/dev/null | wc -l | sed "s/^/iptables rules: /"'],
  ['Connectivity', 'ping -c 2 -W 2 1.1.1.1 2>&1 | tail -n 2; getent hosts example.com || echo "DNS lookup of example.com failed"'],
];

/** Plain-text network report (Generate Network Report). No secrets: no Wi-Fi keys or VPN configs. */
export async function networkReport(): Promise<{ text: string; name: string }> {
  const [backend, dns] = await Promise.all([primaryBackend(), dnsSettings(false)]);
  const host = (await hostCmd(['hostname'])).out.trim() || hostname();
  const now = new Date();
  const out = [`Servix network report — ${host}`, `Generated ${now.toISOString()}`, '', `Configuration tool: ${backend ?? 'none detected'}`, `DNS managed by: ${dns.manager} (${dns.configPath})`, `DNS servers: ${dns.servers.map((s) => s.address + (s.iface ? ` (${s.iface})` : '')).join(', ') || 'none'}`, `Search domains: ${dns.searchDomains.join(' ') || 'none'}`];
  for (const [title, cmd] of SECTIONS) {
    const r = await hostCmd(['sh', '-c', cmd], 30_000);
    out.push('', `== ${title} ==`, (r.out || r.err).trim() || '(no output)');
  }
  return { text: `${out.join('\n')}\n`, name: `network-report-${host}-${now.toISOString().slice(0, 10)}.txt` };
}
