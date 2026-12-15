// Author: RAUSHAN KUMAR CHAUDHARY
import type { OpenPort } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';

/** `ss -H -tulnp` lines. Pure (tested). */
export function parseListening(text: string): OpenPort[] {
  const out: OpenPort[] = [];
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    const c = line.trim().split(/\s+/);
    if (c.length < 5) continue;
    const proto = c[0] === 'udp' ? 'udp' : c[0] === 'tcp' ? 'tcp' : null;
    const local = c[4]!;
    const m = /^(.*):(\d+)$/.exec(local);
    if (!proto || !m) continue;
    const address = m[1]!.replace(/^\[|\]$/g, '').replace(/%\S+$/, '');
    const port = Number(m[2]);
    const process = /users:\(\("([^"]+)"/.exec(line)?.[1] ?? null;
    const pub = !/^(127\.|::1$|localhost)/.test(address);
    const key = `${proto}/${port}/${pub}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ protocol: proto, address: address === '*' ? '0.0.0.0' : address, port, process, public: pub });
  }
  return out.sort((a, b) => a.port - b.port);
}

export async function listeningPorts(): Promise<OpenPort[]> {
  return parseListening((await hostCmd(['ss', '-H', '-tulnp'])).out);
}
