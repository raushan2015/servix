// Author: RAUSHAN KUMAR CHAUDHARY
import { Socket } from 'node:net';
import { Resolver } from 'node:dns/promises';
import type { NetDiagResult, NetDiagTool } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostWhich } from '../../host-fs.js';
import { bad } from '../../http.js';
import { parseResolvConf } from '../dns/resolver.js';
import { findInterface } from './config.js';
import { routeTable } from './route-table.js';

const HOST = /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,62})(\.[A-Za-z0-9]([A-Za-z0-9-]{0,62}))*\.?$|^[0-9a-fA-F:.]+$/;

function target(v: unknown): string {
  if (typeof v !== 'string' || !HOST.test(v.trim()) || v.trim().startsWith('-')) throw bad('INVALID_INPUT', 'Enter a host name or IP address');
  return v.trim();
}

/** "4 packets transmitted, 4 received, 0% packet loss" + "rtt min/avg/max/mdev = …". Pure (tested). */
export function pingSummary(out: string): { ok: boolean; summary: string } {
  const tx = /(\d+) packets transmitted, (\d+) (?:packets )?received/.exec(out);
  const avg = /= [\d.]+\/([\d.]+)\//.exec(out)?.[1];
  if (!tx) return { ok: false, summary: out.trim().split('\n').pop() || 'No reply' };
  const ok = Number(tx[2]) > 0;
  return { ok, summary: `${tx[2]}/${tx[1]} replies${avg ? `, average ${Number(avg).toFixed(1)} ms` : ''}` };
}

const NO_PING: NetDiagResult = { tool: 'ping', ok: false, summary: 'ping is not installed on this server (package iputils-ping / iputils / inetutils)', output: '' };

async function ping(host: string): Promise<NetDiagResult> {
  if (!(await hostWhich('ping'))) return NO_PING;
  const r = await hostCmd(['ping', '-c', '4', '-W', '2', '-i', '0.5', host], 20_000);
  const out = `${r.out}${r.err}`;
  return { tool: 'ping', ...pingSummary(out), output: out.trim() };
}

async function traceroute(host: string): Promise<NetDiagResult> {
  const bin = await hostWhich('traceroute', 'tracepath', 'mtr');
  if (!bin) return { tool: 'traceroute', ok: false, summary: 'No traceroute tool is installed (traceroute, tracepath or mtr)', output: '' };
  const argv = bin === 'traceroute' ? ['traceroute', '-n', '-w', '2', '-q', '1', '-m', '20', host] : bin === 'tracepath' ? ['tracepath', '-n', '-m', '20', host] : ['mtr', '-n', '-r', '-c', '1', '-m', '20', host];
  const r = await hostCmd(argv, 90_000);
  const out = `${r.out}${r.err}`.trim();
  const hops = out.split('\n').filter((l) => /^\s*\d+[:?]?\s/.test(l) || /^\s*\d+\.\|--/.test(l)).length;
  return { tool: 'traceroute', ok: r.code === 0, summary: r.code === 0 ? `${hops} hops to ${host}` : `Trace failed`, output: out };
}

async function dnsLookup(host: string): Promise<NetDiagResult> {
  const servers = parseResolvConf((await hostRead('/etc/resolv.conf')) ?? '').nameservers;
  const r = new Resolver({ timeout: 3000, tries: 2 });
  if (servers.length) r.setServers(servers);
  const lines: string[] = [`Server: ${servers.join(', ') || '(system default)'}`, `Name:   ${host}`, ''];
  const started = Date.now();
  let found = 0;
  for (const [type, fn] of [
    ['A', () => r.resolve4(host)],
    ['AAAA', () => r.resolve6(host)],
    ['CNAME', () => r.resolveCname(host)],
    ['MX', async () => (await r.resolveMx(host)).map((m) => `${m.priority} ${m.exchange || '.'}`)],
    ['NS', () => r.resolveNs(host)],
    ['TXT', async () => (await r.resolveTxt(host)).map((t) => t.join(''))],
  ] as const) {
    try {
      const v = await fn();
      found += v.length;
      for (const x of v) lines.push(`${type.padEnd(6)} ${x}`);
    } catch {
      /* no record of this type */
    }
  }
  // What the host itself resolves (nsswitch: /etc/hosts first).
  const g = await hostCmd(['getent', 'ahosts', host], 10_000);
  const local = [...new Set(g.out.split('\n').map((l) => l.split(/\s+/)[0]).filter(Boolean))];
  if (local.length) lines.push('', `System resolver (getent): ${local.join(', ')}`);
  const ms = Date.now() - started;
  return { tool: 'dns', ok: found > 0 || local.length > 0, summary: found || local.length ? `${found || local.length} record${(found || local.length) === 1 ? '' : 's'} in ${ms} ms` : `${host} did not resolve`, output: lines.join('\n') };
}

function portTest(host: string, port: number): Promise<NetDiagResult> {
  return new Promise((resolve) => {
    const s = new Socket();
    const t0 = Date.now();
    const done = (ok: boolean, why: string) => {
      s.destroy();
      resolve({ tool: 'port', ok, summary: ok ? `${host}:${port} is open (${Date.now() - t0} ms)` : `${host}:${port} ${why}`, output: `TCP connect to ${host} port ${port}: ${ok ? 'connected' : why}` });
    };
    s.setTimeout(5000);
    s.once('connect', () => done(true, ''));
    s.once('timeout', () => done(false, 'did not answer within 5 s (filtered)'));
    s.once('error', (e: NodeJS.ErrnoException) => done(false, e.code === 'ECONNREFUSED' ? 'is closed (connection refused)' : e.code === 'ENOTFOUND' ? 'does not resolve' : `failed (${e.code ?? e.message})`));
    s.connect(port, host);
  });
}

async function interfaceTest(name: unknown): Promise<NetDiagResult> {
  const i = await findInterface(name);
  const lines = [`Interface: ${i.name} (${i.typeLabel})`, `Admin state: ${i.adminUp ? 'up' : 'down'}`, `Link: ${i.carrier ? 'carrier detected' : 'no carrier'}${i.speedMbps ? `, ${i.speedMbps} Mb/s ${i.duplex ?? ''}` : ''}`, `IPv4: ${i.ipv4.map((a) => a.cidr).join(', ') || 'none'}`, `IPv6: ${i.ipv6.map((a) => a.cidr).join(', ') || 'none'}`, `Errors: rx ${i.rxErrors}, tx ${i.txErrors}; dropped: rx ${i.rxDropped}, tx ${i.txDropped}`];
  let ok = i.adminUp && i.carrier;
  const gw = (await routeTable()).find((r) => r.destination === 'default' && r.dev === i.name && r.gateway);
  if (gw?.gateway && !(await hostWhich('ping'))) lines.push(`Gateway ${gw.gateway}: not tested (ping is not installed)`);
  else if (gw?.gateway) {
    const p = pingSummary((await hostCmd(['ping', '-c', '3', '-W', '2', '-i', '0.5', '-I', i.name, gw.gateway], 15_000)).out);
    lines.push(`Gateway ${gw.gateway}: ${p.summary}`);
    ok = ok && p.ok;
  } else lines.push('Gateway: none on this interface');
  if (!i.ipv4.length && !i.ipv6.some((a) => a.scope === 'global')) ok = false;
  return { tool: 'interface', ok, summary: ok ? `${i.name} is working` : `${i.name} has a problem`, output: lines.join('\n') };
}

/** Download (and upload) throughput against Cloudflare's speed test endpoints, from the host. */
async function speedTest(): Promise<NetDiagResult> {
  const curl = await hostWhich('curl');
  if (!curl) return { tool: 'speed', ok: false, summary: 'curl is not installed on this server', output: '' };
  const down = await hostCmd(['curl', '-s', '-o', '/dev/null', '--max-time', '20', '-w', '%{speed_download} %{time_starttransfer}', 'https://speed.cloudflare.com/__down?bytes=50000000'], 30_000);
  const up = await hostCmd(['sh', '-c', 'head -c 10000000 /dev/zero | curl -s -o /dev/null --max-time 20 -w "%{speed_upload}" --data-binary @- https://speed.cloudflare.com/__up'], 30_000);
  const [dl, ttfb] = down.out.trim().split(' ').map(Number);
  const ul = Number(up.out.trim());
  const mbps = (bps: number) => `${((bps * 8) / 1e6).toFixed(1)} Mbps`;
  if (!dl) return { tool: 'speed', ok: false, summary: 'Speed test server not reachable', output: `${down.err}${up.err}`.trim() };
  return { tool: 'speed', ok: true, summary: `↓ ${mbps(dl)}  ↑ ${ul ? mbps(ul) : '—'}`, output: [`Download: ${mbps(dl)} (50 MB)`, `Upload:   ${ul ? mbps(ul) : 'failed'} (10 MB)`, `Latency (first byte): ${ttfb ? `${Math.round(ttfb * 1000)} ms` : '—'}`, 'Server: speed.cloudflare.com'].join('\n') };
}

export async function runDiagnostic(b: Record<string, unknown>): Promise<NetDiagResult> {
  const tool = b.tool as NetDiagTool;
  if (tool === 'ping') return ping(target(b.target));
  if (tool === 'traceroute') return traceroute(target(b.target));
  if (tool === 'dns') return dnsLookup(target(b.target));
  if (tool === 'port') {
    const port = Number(b.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw bad('INVALID_INPUT', 'Port must be 1–65535');
    return portTest(target(b.target), port);
  }
  if (tool === 'interface') return interfaceTest(b.target);
  if (tool === 'speed') return speedTest();
  throw bad('INVALID_INPUT', 'Unknown diagnostic');
}
