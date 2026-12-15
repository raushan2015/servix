// Author: RAUSHAN KUMAR CHAUDHARY
import type { DnsResolverSettings } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { dnsManager } from './resolver.js';

export const RESOLVED_SETTINGS_DROPIN = '/etc/systemd/resolved.conf.d/zz-servix-settings.conf';

const KEYS = {
  dnsOverTls: { key: 'DNSOverTLS', values: ['yes', 'no', 'opportunistic'], def: 'no' },
  dnssec: { key: 'DNSSEC', values: ['yes', 'no', 'allow-downgrade'], def: 'no' },
  llmnr: { key: 'LLMNR', values: ['yes', 'no', 'resolve'], def: 'yes' },
  mdns: { key: 'MulticastDNS', values: ['yes', 'no', 'resolve'], def: 'yes' },
  cache: { key: 'Cache', values: ['yes', 'no', 'no-negative'], def: 'yes' },
} as const;

/** Last assignment of each key in a (merged) resolved.conf. Pure (tested). */
export function parseResolvedConf(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    const m = /^\s*([A-Za-z]+)\s*=\s*(.*?)\s*$/.exec(raw);
    if (m && !raw.trim().startsWith('#')) out[m[1]!] = m[2]!;
  }
  return out;
}

/** The resolver options in force (main file plus every drop-in, in systemd's own order). */
export async function resolverSettings(): Promise<DnsResolverSettings> {
  const supported = (await dnsManager()) === 'systemd-resolved';
  let conf: Record<string, string> = {};
  if (supported) {
    const merged = await hostCmd(['systemd-analyze', 'cat-config', 'systemd/resolved.conf'], 10_000);
    conf = parseResolvedConf(merged.code === 0 ? merged.out : `${(await hostRead('/etc/systemd/resolved.conf')) ?? ''}\n${(await hostRead(RESOLVED_SETTINGS_DROPIN)) ?? ''}`);
  }
  const get = (k: keyof typeof KEYS) => conf[KEYS[k].key]?.toLowerCase() || KEYS[k].def;
  return { supported, dnsOverTls: get('dnsOverTls'), dnssec: get('dnssec'), llmnr: get('llmnr'), mdns: get('mdns'), cache: get('cache'), resolveSingleLabel: /^(yes|true|1|on)$/i.test(conf.ResolveUnicastSingleLabel ?? 'no') };
}

/** POST /v1/dns/resolver — write the resolver options to a systemd-resolved drop-in and restart it. */
export async function updateResolverSettings(body: Record<string, unknown>): Promise<{ ok: true }> {
  const manager = await dnsManager();
  if (manager !== 'systemd-resolved') throw new AgentError(409, 'NOT_SUPPORTED', `These options belong to systemd-resolved; DNS on this server is managed by ${manager}.`);
  const lines = ['# Managed by Servix (My Server › Settings › DNS & Host Resolution)', '[Resolve]'];
  for (const [field, spec] of Object.entries(KEYS)) {
    const v = body[field];
    if (v == null) continue;
    if (typeof v !== 'string' || !(spec.values as readonly string[]).includes(v)) throw bad('INVALID_INPUT', `${spec.key} must be one of: ${spec.values.join(', ')}`);
    lines.push(`${spec.key}=${v}`);
  }
  if (body.resolveSingleLabel != null) {
    if (typeof body.resolveSingleLabel !== 'boolean') throw bad('INVALID_INPUT', 'resolveSingleLabel must be true or false');
    lines.push(`ResolveUnicastSingleLabel=${body.resolveSingleLabel ? 'yes' : 'no'}`);
  }
  const before = await hostRead(RESOLVED_SETTINGS_DROPIN);
  await hostCmdOk(['mkdir', '-p', '/etc/systemd/resolved.conf.d']);
  await hostWrite(RESOLVED_SETTINGS_DROPIN, `${lines.join('\n')}\n`);
  const r = await hostCmd(['systemctl', 'restart', 'systemd-resolved'], 30_000);
  if (r.code !== 0) {
    // Never leave the server without name resolution: put the previous options back.
    if (before == null) await hostCmd(['rm', '-f', RESOLVED_SETTINGS_DROPIN]);
    else await hostWrite(RESOLVED_SETTINGS_DROPIN, before);
    await hostCmd(['systemctl', 'restart', 'systemd-resolved'], 30_000);
    throw new AgentError(422, 'COMMAND_FAILED', `systemd-resolved did not accept the new options: ${(r.err || r.out).trim().split('\n').pop() ?? ''}`);
  }
  return { ok: true };
}

/** POST /v1/dns/cache/clear — drop the cached answers of whichever caching resolver this host runs. */
export async function clearDnsCache(): Promise<{ ok: true; cleared: string }> {
  const tries: [string, string[]][] = [
    ['systemd-resolved', ['resolvectl', 'flush-caches']],
    ['systemd-resolved', ['systemd-resolve', '--flush-caches']],
    ['unbound', ['unbound-control', 'flush_zone', '.']],
    ['nscd', ['nscd', '-i', 'hosts']],
    ['dnsmasq', ['pkill', '-HUP', '-x', 'dnsmasq']],
  ];
  for (const [name, argv] of tries) if ((await hostCmd(argv, 15_000)).code === 0) return { ok: true, cleared: name };
  throw new AgentError(409, 'NOT_SUPPORTED', 'No caching resolver (systemd-resolved, unbound, nscd or dnsmasq) is running on this server.');
}
