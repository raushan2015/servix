// Author: RAUSHAN KUMAR CHAUDHARY
import { hostRead } from '../../../host-fs.js';

let cache: Map<string, string> | null = null;

/** "22/tcp" → "ssh" from the host's /etc/services. Pure parser (tested). */
export function parseServices(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split('\n')) {
    const m = /^([A-Za-z0-9][\w.+-]*)\s+(\d+)\/(tcp|udp)/.exec(line);
    if (m && !out.has(`${m[2]}/${m[3]}`)) out.set(`${m[2]}/${m[3]}`, m[1]!);
  }
  return out;
}

export async function serviceNames(): Promise<Map<string, string>> {
  cache ??= parseServices((await hostRead('/etc/services')) ?? '');
  return cache;
}

/** Display name for a port ("SSH", "HTTPS"), from /etc/services. */
export function serviceLabel(names: Map<string, string>, port: string | null, proto: string): string | null {
  if (!port || !/^\d+$/.test(port)) return port && !/^\d/.test(port) ? port : null;
  const n = names.get(`${port}/${proto === 'udp' ? 'udp' : 'tcp'}`) ?? names.get(`${port}/udp`);
  return n ? (n.length <= 5 ? n.toUpperCase() : n) : null;
}
