// Author: RAUSHAN KUMAR CHAUDHARY
import type { DnsLogEntry, DnsOverview, DnsTestResult, HostFileEntry } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead } from '../../host-fs.js';
import { dnsSettings } from './resolver.js';
import { parseHostsLine } from './write-hosts.js';
import { resolverSettings } from './write-resolver.js';
import { journalAvailable } from '../logs/journal.js';

async function parseHosts(): Promise<HostFileEntry[]> {
  const text = (await hostRead('/etc/hosts')) ?? '';
  return text.split('\n').map(parseHostsLine).filter((e): e is HostFileEntry => !!e);
}

/**
 * Real DNS-related journal lines: dnsmasq/unbound log every query when the
 * admin enabled it; systemd-resolved logs queries only with debug logging.
 * Without logging the page shows an empty state — not invented queries.
 */
async function dnsLogs(): Promise<{ logs: DnsLogEntry[]; logging: boolean; top: { domain: string; count: number }[]; perMinute: number }> {
  const none = { logs: [], logging: false, top: [], perMinute: 0 };
  const hasJournal = await journalAvailable();
  if (!hasJournal) return none;
  const r = await hostCmd(
    ['journalctl', '-u', 'dnsmasq', '-u', 'dnsmasq.service', '-u', 'unbound', '-u', 'unbound.service', '-n', '2000', '--no-pager', '-o', 'json'],
    15_000,
  );
  if (r.code !== 0 || !r.out.trim()) return none;

  const logs: DnsLogEntry[] = [];
  let logging = false;
  for (const line of r.out.trim().split('\n')) {
    let rec: { __REALTIME_TIMESTAMP?: string; MESSAGE?: string | number[] };
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const msg = Array.isArray(rec.MESSAGE) ? Buffer.from(rec.MESSAGE).toString('utf8') : rec.MESSAGE ?? '';
    if (!msg) continue;
    // dnsmasq: "query[A] google.com from 192.168.1.50" + "reply google.com is 142.250.x"
    const q = /query\[(\w+)\]\s+(\S+)\s+from\s+(\S+)/i.exec(msg);
    const reply = /reply\s+(\S+)\s+is\s+(\S+)/i.exec(msg);
    if (q) {
      logging = true;
      const at = rec.__REALTIME_TIMESTAMP ? new Date(Number(rec.__REALTIME_TIMESTAMP) / 1000) : new Date();
      logs.push({ time: at.toISOString(), query: q[2]!, type: q[1]!, result: 'pending', responseTime: '—', source: q[3]! });
    } else if (reply) {
      logging = true;
      const open = logs.find((l) => l.query === reply[1] && l.result === 'pending');
      if (open) open.result = reply[2]!;
    }
  }
  const counts = new Map<string, number>();
  for (const l of logs) counts.set(l.query, (counts.get(l.query) ?? 0) + 1);
  const top = [...counts].map(([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count).slice(0, 5);
  const recent = logs.filter((l) => Date.now() - Date.parse(l.time) < 5 * 60_000).length;
  // Unmatched pending queries are incomplete — drop them.
  const complete = logs.filter((l) => l.result !== 'pending').slice(-20).reverse();
  return { logs: complete, logging, top, perMinute: Math.round(recent / 5) };
}

export async function dnsOverview(): Promise<DnsOverview> {
  const [settings, hosts, resolver, journal] = await Promise.all([dnsSettings(true), parseHosts(), resolverSettings(), dnsLogs()]);

  // Cache counters exist only where systemd-resolved runs.
  let cache: DnsOverview['cache'] = null;
  const stats = await hostCmd(['resolvectl', 'statistics'], 10_000);
  if (stats.code === 0 && /Cache/.test(stats.out)) {
    const n = (re: RegExp) => Number(re.exec(stats.out)?.[1] ?? 0);
    cache = { size: n(/Current Cache Size:\s+(\d+)/), hits: n(/Cache Hits:\s+(\d+)/), misses: n(/Cache Misses:\s+(\d+)/) };
  }

  // A local stub (127.0.0.53) always answers; judge the real upstream servers.
  const up = settings.servers.filter((s) => s.reachable).length;
  const status: DnsOverview['status'] = !settings.servers.length || up === settings.servers.length ? 'Operational' : up ? 'Degraded' : 'Offline';

  return {
    status,
    activeServers: settings.servers.length,
    localHostEntries: hosts.length,
    domainSearchCount: settings.searchDomains.length,
    // Only real when the resolver logs queries; otherwise 0.
    queryRate: journal.perMinute,
    cache,
    topDomains: journal.top,
    resolverSettings: resolver,
    servers: settings.servers,
    searchDomains: settings.searchDomains,
    manager: settings.manager,
    queryLogging: journal.logging,
    hosts,
    logs: journal.logs,
  };
}

/** POST /v1/dns/test — really resolve a name on the host (the way its programs would) and time it. */
export async function dnsTest(body: Record<string, unknown>): Promise<DnsTestResult> {
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'ubuntu.com';
  if (!/^[a-z0-9_]([a-z0-9_.-]{0,251}[a-z0-9])?\.?$/i.test(name)) throw Object.assign(new Error('Enter a host name'), { status: 400, code: 'INVALID_INPUT' });

  const at = Date.now();
  // ahosts lists every address family (glibc); musl's getent only knows `hosts`.
  let r = await hostCmd(['getent', 'ahosts', name], 10_000);
  if (r.code !== 0 && !r.out.trim()) r = await hostCmd(['getent', 'hosts', name], 10_000);
  const ms = Date.now() - at;
  const rows = r.code === 0 ? r.out.trim().split('\n').map((l) => l.trim().split(/\s+/)) : [];
  const ips = [...new Set(rows.map((p) => p[0] ?? '').filter(Boolean))];
  const canonical = rows.map((p) => p[p.length - 1] ?? '').find((x) => x && !/^(STREAM|DGRAM|RAW)$/.test(x) && !ips.includes(x)) ?? null;

  const settings = await dnsSettings(false);
  let source: string = settings.manager === 'file' ? 'resolv.conf' : settings.manager;
  const inHosts = ((await hostRead('/etc/hosts')) ?? '').split('\n').map(parseHostsLine).some((e) => e && [e.hostname, ...e.aliases].includes(name));
  if (inHosts) source = '/etc/hosts';
  else if (settings.manager === 'systemd-resolved' && rows.length) {
    const q = await hostCmd(['resolvectl', 'query', name], 10_000);
    const from = /Data from:\s*(.+)$/m.exec(q.out)?.[1]?.trim();
    if (from) source = `systemd-resolved (${from})`;
  }
  return {
    ok: ips.length > 0,
    name,
    result: ips.length ? 'Success' : 'Could not resolve',
    ms,
    ipv4: ips.filter((i) => !i.includes(':')),
    ipv6: ips.filter((i) => i.includes(':')),
    canonical: canonical ?? (ips.length ? name : null),
    source,
    servers: settings.servers.map((s) => s.address),
  };
}
