// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Server address normalization and security rules (MOBILE-SYSTEM-DESIGN §2.1, §2.3).
 */

export type AddressSecurity = 'https' | 'http-private' | 'http-public';

export interface ParsedServerAddress {
  /** Normalized base URL without a trailing slash, e.g. "http://192.168.1.10:3210". */
  url: string;
  /** Hostname (without port), e.g. "192.168.1.10" or "panel.example.com". */
  hostname: string;
  /** Hostname with port if non-default, used as default display name. */
  host: string;
  /** Whether the address uses HTTPS, HTTP on a private network, or HTTP on a public address. */
  security: AddressSecurity;
  /** True when the address is on a private/home network or VPN (RFC1918, Tailscale CGNAT, .local, loopback, IPv6 ULA/link-local). */
  isPrivate: boolean;
}

/**
 * Checks whether a hostname is a private/local network address:
 * - localhost, 127.0.0.0/8, ::1
 * - 10.0.0.0/8
 * - 172.16.0.0/12 (172.16.* – 172.31.*)
 * - 192.168.0.0/16
 * - 100.64.0.0/10 (100.64.* – 100.127.*, Tailscale / CGNAT)
 * - *.local, *.lan, *.home, *.internal, *.ts.net (Tailscale MagicDNS) or single-label local hostnames
 * - IPv6 fd00::/8, fc00::/7, fe80::/10
 */
export function isPrivateHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (host === 'localhost' || host === '::1') return true;

  // IPv6 ULA (fc00::/7 -> fc.. or fd..) and link-local (fe80::/10)
  if (host.includes(':')) {
    return /^f[cd][0-9a-f]{0,2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host);
  }

  // IPv4 check
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    const c = Number(ipv4[3]);
    const d = Number(ipv4[4]);
    if ([a, b, c, d].some((n) => n < 0 || n > 255)) return false;
    if (a === 10 || a === 127) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    return false;
  }

  if (
    host.endsWith('.local') ||
    host.endsWith('.lan') ||
    host.endsWith('.home') ||
    host.endsWith('.internal') ||
    host.endsWith('.ts.net')
  ) {
    return true;
  }

  // Single-label hostname on a LAN (no dots)
  if (!host.includes('.')) return true;

  return false;
}

/** Extract the hostname before a scheme is added so we know whether to default to http:// or https://. */
function extractPreliminaryHostname(raw: string): string {
  const withoutPath = raw.split('/')[0] ?? '';
  if (withoutPath.startsWith('[')) {
    const end = withoutPath.indexOf(']');
    return end !== -1 ? withoutPath.slice(1, end) : withoutPath;
  }
  return withoutPath.split(':')[0] ?? '';
}

function hasPreliminaryPort(raw: string): boolean {
  const withoutPath = raw.split('/')[0] ?? '';
  if (withoutPath.startsWith('[')) {
    const end = withoutPath.indexOf(']');
    return end !== -1 && withoutPath.slice(end + 1).startsWith(':');
  }
  return withoutPath.includes(':');
}

export function hasExplicitScheme(input: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input.trim());
}

export function flipAddressScheme(parsed: ParsedServerAddress): ParsedServerAddress {
  const nextUrl = parsed.url.startsWith('https://')
    ? `http://${parsed.url.slice('https://'.length)}`
    : `https://${parsed.url.slice('http://'.length)}`;
  const nextSecurity: AddressSecurity = nextUrl.startsWith('https://')
    ? 'https'
    : parsed.isPrivate
      ? 'http-private'
      : 'http-public';
  return {
    ...parsed,
    url: nextUrl,
    security: nextSecurity,
  };
}

/**
 * Parse and normalize a server address entered by the user.
 * Adds `http://` when no scheme is given and the address is private (except portless `*.ts.net` Tailscale Serve/Funnel HTTPS domains), `https://` otherwise (§2.1).
 */
export function parseServerAddress(input: string): ParsedServerAddress | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let withScheme = trimmed;
  if (!hasExplicitScheme(trimmed)) {
    const prelimHost = extractPreliminaryHostname(trimmed);
    if (!prelimHost) return null;
    const isPortlessTsNet = prelimHost.toLowerCase().endsWith('.ts.net') && !hasPreliminaryPort(trimmed);
    const scheme = isPrivateHostname(prelimHost) && !isPortlessTsNet ? 'http://' : 'https://';
    withScheme = `${scheme}${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  if (!parsed.hostname) {
    return null;
  }

  const isPrivate = isPrivateHostname(parsed.hostname);
  const security: AddressSecurity =
    parsed.protocol === 'https:' ? 'https' : isPrivate ? 'http-private' : 'http-public';

  const basePath = parsed.pathname.replace(/\/+$/, '').replace(/\/api(\/v1(\/panel)?)?$/, '');
  const url = `${parsed.protocol}//${parsed.host}${basePath}`;

  return {
    url,
    hostname: parsed.hostname,
    host: parsed.host,
    security,
    isPrivate,
  };
}
