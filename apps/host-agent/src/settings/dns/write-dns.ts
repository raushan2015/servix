// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP } from 'node:net';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { bad } from '../../http.js';
import { readNetworkCfg, removeCfgVar, setCfgVar, writeNetworkCfg } from '../network/unraid-cfg.js';
import { serviceCtl } from '../service-ctl.js';
import { forgetProbes } from './probe.js';
import { dnsManager, NM_DNS_CONF, OPENRESOLV_CONF, parseResolvConf, RESOLV, RESOLVCONF_HEAD, RESOLVED_DROPIN } from './resolver.js';

const DOMAIN = /^(?=.{1,253}$)([A-Za-z0-9_]([A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.?$/;
const OPTION = /^[a-z][a-z0-9-]*(:\d{1,3})?$/;

export interface DnsInput {
  servers: string[];
  searchDomains: string[];
  options: string[];
}

export function checkDnsInput(body: Record<string, unknown>): DnsInput {
  const arr = (v: unknown, what: string, ok: (s: string) => boolean, max: number) => {
    if (v == null) return [];
    if (!Array.isArray(v) || v.length > max) throw bad('INVALID_INPUT', `Invalid ${what}`);
    const out = v.map((x) => (typeof x === 'string' ? x.trim() : ''));
    const badOne = out.find((x) => !ok(x));
    if (badOne !== undefined) throw bad('INVALID_INPUT', `"${badOne}" is not a valid ${what}`);
    return [...new Set(out)];
  };
  return {
    servers: arr(body.servers, 'DNS server address', (s) => isIP(s.replace(/%[A-Za-z0-9_.-]+$/, '')) !== 0, 8),
    searchDomains: arr(body.searchDomains, 'search domain', (s) => DOMAIN.test(s), 6),
    options: arr(body.options, 'resolver option', (s) => OPTION.test(s), 10),
  };
}

/** Replace nameserver/search/options lines, keeping comments and anything else. Pure (tested). */
export function rewriteResolvConf(text: string, d: DnsInput, header?: string): string {
  const kept = text.split('\n').filter((l) => !/^\s*(nameserver|search|domain|options)\b/.test(l));
  while (kept.length && kept[kept.length - 1] === '') kept.pop();
  const lines = [...kept];
  if (!text && header) lines.push(header);
  if (d.searchDomains.length) lines.push(`search ${d.searchDomains.join(' ')}`);
  for (const s of d.servers) lines.push(`nameserver ${s}`);
  if (d.options.length) lines.push(`options ${d.options.join(' ')}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Save the system-wide DNS servers, search domains and options where this
 * host's resolver manager reads them, and apply them now.
 */
export async function setDns(body: Record<string, unknown>): Promise<{ ok: true }> {
  const d = checkDnsInput(body);
  const manager = await dnsManager();
  if (manager === 'systemd-resolved') {
    // An empty assignment resets lists set by earlier files; zz- sorts last.
    const text = `# Managed by Servix (My Server › Settings › Network)\n[Resolve]\nDNS=\n${d.servers.length ? `DNS=${d.servers.join(' ')}\n` : ''}Domains=\n${d.searchDomains.length ? `Domains=${d.searchDomains.join(' ')}\n` : ''}`;
    await hostCmd(['mkdir', '-p', '/etc/systemd/resolved.conf.d']);
    await hostWrite(RESOLVED_DROPIN, text);
    await hostCmd(['systemctl', 'restart', 'systemd-resolved'], 30_000);
  } else if (manager === 'NetworkManager') {
    if (!d.servers.length && !d.searchDomains.length && !d.options.length) await hostCmd(['rm', '-f', NM_DNS_CONF]);
    else {
      const text = ['# Managed by Servix (My Server › Settings › Network): overrides DNS from every connection.', '[global-dns]', `searches=${d.searchDomains.join(',')}`, `options=${d.options.join(',')}`, '', '[global-dns-domain-*]', `servers=${d.servers.join(',')}`, ''].join('\n');
      await hostWrite(NM_DNS_CONF, text);
    }
    if ((await hostCmd(['nmcli', 'general', 'reload', 'conf', 'dns-rc'], 30_000)).code !== 0) await serviceCtl(['NetworkManager'], 'restart');
  } else if (manager === 'resolvconf') {
    if (await hostStat(RESOLVCONF_HEAD)) await hostWrite(RESOLVCONF_HEAD, rewriteResolvConf((await hostRead(RESOLVCONF_HEAD)) ?? '', d));
    else {
      let t = (await hostRead(OPENRESOLV_CONF)) ?? '';
      for (const [k, v] of [['name_servers', d.servers], ['search_domains', d.searchDomains], ['resolv_conf_options', d.options]] as const) {
        t = t.split('\n').filter((l) => !new RegExp(`^\\s*${k}=`).test(l)).join('\n').replace(/\n*$/, '\n');
        if (v.length) t += `${k}="${v.join(' ')}"\n`;
      }
      await hostWrite(OPENRESOLV_CONF, t);
    }
    await hostCmd(['resolvconf', '-u'], 30_000);
  } else {
    if (manager === 'unraid') {
      if (d.servers.length > 3) throw bad('INVALID_INPUT', 'Unraid keeps up to 3 DNS servers');
      let cfg = await readNetworkCfg();
      cfg = setCfgVar(cfg, 'DHCP_KEEPRESOLV', d.servers.length ? 'yes' : 'no');
      d.servers.forEach((s, i) => (cfg = setCfgVar(cfg, `DNS_SERVER${i + 1}`, s)));
      for (let i = d.servers.length; i < 3; i++) cfg = removeCfgVar(cfg, `DNS_SERVER${i + 1}`);
      await writeNetworkCfg(cfg);
    }
    // Plain resolv.conf (Unraid, Slackware, Alpine without resolvconf, containers…): written directly.
    const cur = (await hostRead(RESOLV)) ?? '';
    const next = { ...d, servers: d.servers.length ? d.servers : parseResolvConf(cur).nameservers };
    await hostWrite(RESOLV, rewriteResolvConf(cur, next, '# Managed by Servix'));
  }
  forgetProbes();
  return { ok: true };
}
