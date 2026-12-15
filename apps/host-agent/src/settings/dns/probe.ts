// Author: RAUSHAN KUMAR CHAUDHARY
import { Resolver } from 'node:dns/promises';

const cache = new Map<string, { at: number; ok: boolean }>();
const TTL = 60_000;

/** Whether a DNS server answers (a root NS query, 2 s, cached a minute). */
export async function dnsReachable(server: string): Promise<boolean> {
  const hit = cache.get(server);
  if (hit && Date.now() - hit.at < TTL) return hit.ok;
  const r = new Resolver({ timeout: 2000, tries: 1 });
  let ok = false;
  try {
    // Scoped IPv6 (fe80::1%eth0) is fine for c-ares; brackets are not.
    r.setServers([server]);
    await r.resolveNs('.');
    ok = true;
  } catch (e) {
    // An answer of any kind (even "refused") means the server is up.
    const code = (e as { code?: string }).code;
    ok = code === 'ENODATA' || code === 'EREFUSED' || code === 'ENOTFOUND' || code === 'ESERVFAIL';
  }
  cache.set(server, { at: Date.now(), ok });
  return ok;
}

export const forgetProbes = () => cache.clear();
