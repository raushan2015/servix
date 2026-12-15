// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useSyncExternalStore } from 'react';

/** An address of a private network, of this machine or of a VPN: what is sent there does not cross the internet. */
export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.internal') || h.endsWith('.ts.net')) return true;
  // A name without a dot is one the local network gave out.
  if (!h.includes('.') && !h.includes(':')) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(h)) return true;
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(h);
  // 172.16–31: private. 100.64–127: carrier and VPN addresses (Tailscale).
  if (m && ((m[1] === '172' && Number(m[2]) >= 16 && Number(m[2]) <= 31) || (m[1] === '100' && Number(m[2]) >= 64 && Number(m[2]) <= 127))) return true;
  return h === '::1' || /^f[cd][0-9a-f]{2}:/.test(h) || h.startsWith('fe80:');
}

const none = () => () => {};

/**
 * How this page was reached when it was reached without encryption: "public" over the internet, "private" on a
 * private network or a VPN; null over HTTPS (and while the server renders the page).
 */
export function usePlainHttp(): 'public' | 'private' | null {
  return useSyncExternalStore(
    none,
    () => (window.location.protocol !== 'http:' ? null : isPrivateHost(window.location.hostname) ? 'private' : 'public'),
    () => null,
  );
}
