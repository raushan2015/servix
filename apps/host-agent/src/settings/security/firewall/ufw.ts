// Author: RAUSHAN KUMAR CHAUDHARY
import type { FirewallRule } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { serviceLabel } from './services.js';

/** One `ufw show added` line ("ufw allow from 10.0.0.0/8 to any port 22 proto tcp comment 'x'"). Pure (tested). */
export function parseUfwRule(line: string, names: Map<string, string>): FirewallRule | null {
  const m = /^ufw\s+(?:route\s+)?(.*)$/.exec(line.trim());
  if (!m) return null;
  const comment = /\s+comment\s+'((?:[^']|'\\'')*)'\s*$/.exec(m[1]!)?.[1]?.replace(/'\\''/g, "'") ?? '';
  const args = m[1]!.replace(/\s+comment\s+'(?:[^']|'\\'')*'\s*$/, '');
  const t = args.split(/\s+/);
  let i = 0;
  const action = t[i++] as FirewallRule['action'];
  if (!['allow', 'deny', 'reject', 'limit'].includes(action)) return null;
  let direction: 'in' | 'out' = 'in';
  if (t[i] === 'in' || t[i] === 'out') direction = t[i++] as 'in' | 'out';
  let iface: string | null = null;
  if (t[i] === 'on') {
    iface = t[i + 1] ?? null;
    i += 2;
  }
  while (t[i] === 'log' || t[i] === 'log-all') i++;
  let source: string | null = null;
  let port: string | null = null;
  let protocol: FirewallRule['protocol'] = 'any';
  if (t[i] === 'from' || t[i] === 'to' || t[i] === 'proto') {
    for (; i < t.length; i++) {
      if (t[i] === 'from') {
        source = t[++i] === 'any' ? null : t[i]!;
        if (t[i + 1] === 'port') i += 2;
      } else if (t[i] === 'to') {
        i++;
        // An outgoing rule names where the traffic goes; it is kept in `source` like the address of an incoming one.
        if (direction === 'out' && t[i] && t[i] !== 'any') source = t[i]!;
        if (t[i + 1] === 'port') {
          port = t[i + 2]!;
          i += 2;
        }
      } else if (t[i] === 'proto') protocol = t[++i] === 'udp' ? 'udp' : 'tcp';
      else if (t[i] === 'app') i++;
    }
  } else if (t[i]) {
    const [p, pr] = t[i]!.split('/');
    port = p!;
    if (pr) protocol = pr === 'udp' ? 'udp' : 'tcp';
  }
  return {
    id: args,
    action,
    direction,
    protocol,
    port,
    service: serviceLabel(names, port, protocol),
    source,
    description: comment || (iface ? `on ${iface}` : ''),
    v6: false,
  };
}

/** `ufw status verbose` header. Pure (tested). */
export function parseUfwStatus(text: string): { active: boolean; incoming: string | null; outgoing: string | null } {
  const d = /Default:\s*(\w+)\s*\(incoming\),\s*(\w+)\s*\(outgoing\)/.exec(text);
  return { active: /^Status:\s*active/m.test(text), incoming: d?.[1] ?? null, outgoing: d?.[2] ?? null };
}

export async function ufwState(names: Map<string, string>) {
  const [status, added, defaults] = await Promise.all([hostCmd(['ufw', 'status', 'verbose']), hostCmd(['ufw', 'show', 'added']), hostCmd(['sh', '-c', '. /etc/default/ufw 2>/dev/null; echo "$DEFAULT_INPUT_POLICY $DEFAULT_OUTPUT_POLICY"'])]);
  const s = parseUfwStatus(status.out);
  const [inPol, outPol] = defaults.out.trim().split(' ');
  const pol = (p?: string) => (p ? (p === 'DROP' ? 'deny' : p === 'ACCEPT' ? 'allow' : p.toLowerCase()) : null);
  return {
    active: s.active,
    incoming: s.incoming ?? pol(inPol),
    outgoing: s.outgoing ?? pol(outPol),
    rules: added.out.split('\n').map((l) => parseUfwRule(l, names)).filter((r): r is FirewallRule => !!r),
  };
}

const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** The `ufw …` arguments for a rule (and its comment). Pure (tested). */
export function ufwArgs(r: Pick<FirewallRule, 'action' | 'direction' | 'protocol' | 'port' | 'source' | 'description'>): string {
  const parts: string[] = [r.action, r.direction];
  if (r.direction === 'in') parts.push('from', r.source ?? 'any', 'to', 'any');
  else parts.push('from', 'any', 'to', r.source ?? 'any');
  if (r.port) parts.push('port', r.port);
  if (r.protocol !== 'any') parts.push('proto', r.protocol);
  return `${parts.join(' ')}${r.description ? ` comment ${q(r.description)}` : ''}`;
}
