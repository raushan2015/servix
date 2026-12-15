// Author: RAUSHAN KUMAR CHAUDHARY
import type { FirewallRule } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { serviceLabel } from './services.js';

export interface FirewalldZone {
  zone: string;
  target: string;
  services: string[];
  ports: string[];
  richRules: string[];
}

/** `firewall-cmd --list-all` for a zone. Pure (tested). */
export function parseZone(text: string): FirewalldZone {
  const zone = /^(\S+)/.exec(text.trim())?.[1] ?? 'public';
  const field = (k: string) => new RegExp(`^[ \\t]*${k}:[ \\t]*(.*)$`, 'm').exec(text)?.[1]?.trim() ?? '';
  const rich = /^\s*rich rules:\s*\n?([\s\S]*)$/m.exec(text)?.[1] ?? '';
  return { zone, target: field('target') || 'default', services: field('services').split(/\s+/).filter(Boolean), ports: field('ports').split(/\s+/).filter(Boolean), richRules: rich.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('rule')) };
}

/** A rich rule → rule row. Pure (tested). */
export function parseRichRule(rule: string, names: Map<string, string>): FirewallRule {
  const attr = (k: string) => new RegExp(`${k}="([^"]*)"`).exec(rule)?.[1] ?? null;
  const port = /port port="([^"]+)"/.exec(rule)?.[1] ?? null;
  const proto = (/port port="[^"]+" protocol="(\w+)"/.exec(rule)?.[1] ?? 'any') as FirewallRule['protocol'];
  const action = /\s(drop|reject)\s*$|\s(drop|reject)\s/.test(rule) ? (/\sreject/.test(rule) ? 'reject' : 'deny') : 'allow';
  return { id: `rich:${rule}`, action, direction: 'in', protocol: proto, port, service: serviceLabel(names, port, proto), source: /source (?:NOT )?address="([^"]+)"/.exec(rule)?.[1] ?? null, description: attr('family') === 'ipv6' ? 'IPv6' : '', v6: attr('family') === 'ipv6' };
}

export async function firewalldState(names: Map<string, string>) {
  const running = (await hostCmd(['firewall-cmd', '--state'])).out.trim() === 'running';
  const zoneName = (await hostCmd(['firewall-cmd', '--get-default-zone'])).out.trim() || 'public';
  const all = await hostCmd(running ? ['firewall-cmd', `--zone=${zoneName}`, '--list-all'] : ['firewall-offline-cmd', `--zone=${zoneName}`, '--list-all']);
  const z = parseZone(all.out);
  const rules: FirewallRule[] = [];
  for (const s of z.services) {
    const info = await hostCmd([running ? 'firewall-cmd' : 'firewall-offline-cmd', `--info-service=${s}`]);
    const ports = /^[ \t]*ports:[ \t]*(.*)$/m.exec(info.out)?.[1]?.trim() || '';
    const [p, pr] = (ports.split(/\s+/)[0] ?? '').split('/');
    rules.push({ id: `service:${s}`, action: 'allow', direction: 'in', protocol: pr === 'udp' ? 'udp' : pr === 'tcp' ? 'tcp' : 'any', port: p || null, service: s, source: null, description: `Service ${s}`, v6: false });
  }
  for (const pp of z.ports) {
    const [p, pr] = pp.split('/');
    rules.push({ id: `port:${pp}`, action: 'allow', direction: 'in', protocol: pr === 'udp' ? 'udp' : 'tcp', port: p!, service: serviceLabel(names, p!, pr ?? 'tcp'), source: null, description: '', v6: false });
  }
  for (const r of z.richRules) rules.push(parseRichRule(r, names));
  return { active: running, zone: z.zone, incoming: z.target === 'ACCEPT' ? 'allow' : z.target === 'DROP' ? 'deny' : 'reject', outgoing: 'allow', rules };
}

/** Rich rule text for a new rule. Pure (tested). */
export function richRule(r: Pick<FirewallRule, 'action' | 'protocol' | 'port' | 'source'>): string {
  const fam = r.source?.includes(':') ? 'ipv6' : 'ipv4';
  const parts = [`rule family="${fam}"`];
  if (r.source) parts.push(`source address="${r.source}"`);
  if (r.port) parts.push(`port port="${r.port}" protocol="${r.protocol === 'any' ? 'tcp' : r.protocol}"`);
  parts.push(r.action === 'allow' || r.action === 'limit' ? 'accept' : r.action === 'reject' ? 'reject' : 'drop');
  return parts.join(' ');
}
