// Author: RAUSHAN KUMAR CHAUDHARY
export interface HostFileEntry {
  ip: string;
  hostname: string;
  aliases: string[];
  comment: string;
}

export interface DnsLogEntry {
  time: string;
  query: string;
  type: string;
  result: string;
  responseTime: string;
  source: string;
}

export interface DnsResolverSettings {
  /** False when this host's resolver is not systemd-resolved (these options do not exist then). */
  supported: boolean;
  /** yes | no | opportunistic */
  dnsOverTls: string;
  /** yes | no | allow-downgrade */
  dnssec: string;
  /** yes | no | resolve */
  llmnr: string;
  /** yes | no | resolve */
  mdns: string;
  /** yes | no | no-negative */
  cache: string;
  resolveSingleLabel: boolean;
}

export interface DnsCacheStats {
  size: number;
  hits: number;
  misses: number;
}

export interface DnsTestResult {
  ok: boolean;
  name: string;
  result: string;
  ms: number;
  ipv4: string[];
  ipv6: string[];
  canonical: string | null;
  /** "systemd-resolved (cache)", "/etc/hosts", "resolv.conf"… */
  source: string;
  /** Upstream servers the resolver uses. */
  servers: string[];
}

export interface DnsOverview {
  status: 'Operational' | 'Degraded' | 'Offline';
  activeServers: number;
  localHostEntries: number;
  domainSearchCount: number;
  /** Queries per minute — only real when a resolver logs queries on this host. */
  queryRate: number;
  /** Null when the host has no caching resolver whose statistics can be read. */
  cache: DnsCacheStats | null;
  /** Most queried names in the logged window — empty unless the resolver logs queries. */
  topDomains: { domain: string; count: number }[];
  resolverSettings: DnsResolverSettings;
  /** The real upstream servers in use (added by the real implementation). */
  servers: { address: string; iface: string | null; configured: boolean; reachable: boolean | null }[];
  /** Search domains from resolv.conf / resolved. */
  searchDomains: string[];
  /** Who writes resolv.conf here. */
  manager: 'systemd-resolved' | 'NetworkManager' | 'resolvconf' | 'unraid' | 'file';
  /** True when a resolver that logs every query (dnsmasq/unbound with log-queries) runs. */
  queryLogging: boolean;
  hosts: HostFileEntry[];
  logs: DnsLogEntry[];
}
