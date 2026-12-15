// Author: RAUSHAN KUMAR CHAUDHARY
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { problem } from '../../../core/errors/problem.js';

const BLOCKED_HOSTS = new Set([
  'metadata.google.internal',
  'metadata.goog',
  'metadata.aws.internal',
  '169.254.169.254',
  '169.254.170.2',
  '100.100.100.200',
]);

const INTERNAL_INFRA_PORTS = new Set([5432, 5440, 5441, 6379, 6390, 6391]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  return (((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0);
}

/**
 * Parses any canonical or shorthand IPv6 address (including embedded trailing dotted IPv4 like `::ffff:127.0.0.1`)
 * into eight 16-bit numeric hextets, or returns null if malformed.
 */
function parseIpv6Hextets(ip: string): number[] | null {
  let addr = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  if (isIP(addr) !== 6) return null;

  // Convert trailing dotted-quad IPv4 (e.g. ::ffff:127.0.0.1) into two 16-bit hex groups.
  const lastColon = addr.lastIndexOf(':');
  if (lastColon !== -1 && addr.slice(lastColon + 1).includes('.')) {
    const v4Part = addr.slice(lastColon + 1);
    if (isIP(v4Part) !== 4) return null;
    const octets = v4Part.split('.').map(Number);
    const hi = ((octets[0]! << 8) | octets[1]!).toString(16);
    const lo = ((octets[2]! << 8) | octets[3]!).toString(16);
    addr = `${addr.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const dblIdx = addr.indexOf('::');
  if (dblIdx !== -1) {
    if (addr.indexOf('::', dblIdx + 2) !== -1) return null;
    const leftRaw = addr.slice(0, dblIdx);
    const rightRaw = addr.slice(dblIdx + 2);
    const left = leftRaw ? leftRaw.split(':') : [];
    const right = rightRaw ? rightRaw.split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    const groups = [...left, ...Array(missing).fill('0'), ...right];
    const nums = groups.map((g) => Number.parseInt(g, 16));
    return nums.length === 8 && nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? nums : null;
  }

  const groups = addr.split(':');
  if (groups.length !== 8) return null;
  const nums = groups.map((g) => Number.parseInt(g, 16));
  return nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? nums : null;
}

/** Extracts an embedded IPv4 dotted string if `groups` is IPv4-mapped (`::ffff:0:0/96`), IPv4-compatible, or NAT64. */
function extractEmbeddedIpv4(groups: number[]): string | null {
  const isV4Mapped =
    groups[0] === 0 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0 && groups[4] === 0 && groups[5] === 0xffff;
  const isV4Compatible =
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0 &&
    !(groups[6] === 0 && (groups[7] === 0 || groups[7] === 1));
  const isNat64WellKnown =
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0;
  const isNat64Local = groups[0] === 0x0064 && groups[1] === 0xff9b && groups[2] === 0x0001;

  if (!isV4Mapped && !isV4Compatible && !isNat64WellKnown && !isNat64Local) return null;
  const a = (groups[6]! >> 8) & 0xff;
  const b = groups[6]! & 0xff;
  const c = (groups[7]! >> 8) & 0xff;
  const d = groups[7]! & 0xff;
  return `${a}.${b}.${c}.${d}`;
}

export function isLoopbackIpAddress(ip: string): boolean {
  const cleaned = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  const version = isIP(cleaned);
  if (version === 4) {
    return (ipv4ToInt(cleaned) & 0xff000000) >>> 0 === 0x7f000000;
  }
  if (version === 6) {
    const groups = parseIpv6Hextets(cleaned);
    if (!groups) return false;
    if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true;
    const embedded = extractEmbeddedIpv4(groups);
    return embedded ? isLoopbackIpAddress(embedded) : false;
  }
  return false;
}

export function isBlockedIpAddress(ip: string, opts: { allowLoopback?: boolean } = {}): boolean {
  const cleaned = ip.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]!;
  const version = isIP(cleaned);
  if (!version) return true;

  if (version === 4) {
    const n = ipv4ToInt(cleaned);
    const inCidr = (base: string, maskBits: number) => {
      const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
      return (n & mask) === (ipv4ToInt(base) & mask);
    };
    // 0.0.0.0/8 (unspecified), 169.254.0.0/16 (link-local & cloud metadata), 224.0.0.0/4 (multicast), 240.0.0.0/4 (reserved/broadcast)
    if (inCidr('0.0.0.0', 8) || inCidr('169.254.0.0', 16) || inCidr('224.0.0.0', 4) || inCidr('240.0.0.0', 4)) return true;
    // Alibaba cloud metadata 100.100.100.200
    if (cleaned === '100.100.100.200') return true;
    // Loopback 127.0.0.0/8
    if (inCidr('127.0.0.0', 8) && !opts.allowLoopback) return true;
    return false;
  }

  // IPv6: normalize into 8 hextets so ::ffff:7f00:1, ::ffff:127.0.0.1, 0:0:0:0:0:ffff:7f00:1, etc. are checked uniformly.
  const groups = parseIpv6Hextets(cleaned);
  if (!groups) return true;
  if (groups.every((g) => g === 0)) return true;
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) {
    return !opts.allowLoopback;
  }
  const embeddedV4 = extractEmbeddedIpv4(groups);
  if (embeddedV4) {
    return isBlockedIpAddress(embeddedV4, opts);
  }
  // Link-local fe80::/10, multicast ff00::/8, AWS EC2 metadata fd00:ec2::254
  if ((groups[0]! & 0xffc0) === 0xfe80) return true;
  if ((groups[0]! & 0xff00) === 0xff00) return true;
  if (
    groups[0] === 0xfd00 &&
    groups[1] === 0x0ec2 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0 &&
    groups[6] === 0 &&
    groups[7] === 0x0254
  ) {
    return true;
  }
  return false;
}

/** Parses user-supplied IP, hostname, or URL into a clean http/https URL without path credentials or trailing slash. */
export function parsePeerTargetUrl(rawAddress: string, explicitPort?: number, defaultScheme: 'http' | 'https' = 'http'): URL {
  const trimmed = rawAddress.trim();
  if (!trimmed) throw problem(400, 'INVALID_PEER_ADDRESS', 'Enter a server IP address, hostname, or URL');

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed);
  const candidate = hasScheme
    ? trimmed
    : `${explicitPort === 443 ? 'https' : defaultScheme}://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw problem(400, 'INVALID_PEER_ADDRESS', 'Enter a valid server IP address, hostname, or URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw problem(400, 'UNSUPPORTED_PROTOCOL', 'Only HTTP and HTTPS Servix addresses are supported');
  }
  if (url.username || url.password) {
    throw problem(400, 'INVALID_PEER_ADDRESS', 'URLs with embedded credentials are not allowed');
  }
  if (explicitPort && !hasScheme) {
    url.port = String(explicitPort);
  } else if (explicitPort && !url.port) {
    url.port = String(explicitPort);
  }
  url.pathname = '';
  url.search = '';
  url.hash = '';
  return url;
}

export interface SafePeerResolution {
  url: URL;
  pinnedIp: string;
  family: 4 | 6;
}

/**
 * Validates destination against SSRF & DNS rebinding before opening any socket.
 * Resolves DNS upfront and returns a pinned IP so the HTTP client never re-resolves.
 */
export async function resolveSafePeerTarget(
  url: URL,
  opts: { allowLoopback?: boolean; blockedLoopbackPort?: number } = {},
): Promise<SafePeerResolution> {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTS.has(host)) {
    throw problem(400, 'PEER_ADDRESS_BLOCKED', 'This target address is not allowed for Servix Connect');
  }

  const effectivePort = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (!Number.isInteger(effectivePort) || effectivePort < 1 || effectivePort > 65535) {
    throw problem(400, 'INVALID_PEER_ADDRESS', 'Invalid target port');
  }
  if (INTERNAL_INFRA_PORTS.has(effectivePort)) {
    throw problem(400, 'PEER_ADDRESS_BLOCKED', 'Internal database and cache ports cannot be targeted as Servix peers');
  }

  const allowLoopback = opts.allowLoopback ?? process.env.NODE_ENV === 'test';

  const ipVersion = isIP(host);
  if (ipVersion === 4 || ipVersion === 6) {
    if (isBlockedIpAddress(host, { allowLoopback })) {
      throw problem(400, 'PEER_ADDRESS_BLOCKED', 'This target IP address is blocked by network safety rules');
    }
    if (opts.blockedLoopbackPort && isLoopbackIpAddress(host) && effectivePort === opts.blockedLoopbackPort) {
      throw problem(400, 'PEER_ADDRESS_BLOCKED', 'Cannot connect directly to this installation’s internal API port');
    }
    return { url, pinnedIp: host, family: ipVersion };
  }

  if (host === 'localhost' && !allowLoopback) {
    throw problem(400, 'PEER_ADDRESS_BLOCKED', 'Cannot connect a server to localhost');
  }

  let records: { address: string; family: number }[];
  try {
    records = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw problem(502, 'PEER_UNREACHABLE', `Could not resolve hostname ${host}`);
  }

  if (!records.length) {
    throw problem(502, 'PEER_UNREACHABLE', `Hostname ${host} returned no addresses`);
  }

  for (const r of records) {
    if (isBlockedIpAddress(r.address, { allowLoopback })) {
      throw problem(400, 'PEER_ADDRESS_BLOCKED', `Hostname ${host} resolved to a blocked address`);
    }
  }

  const preferred = records.find((r) => r.family === 4) ?? records[0]!;
  return {
    url,
    pinnedIp: preferred.address,
    family: preferred.family === 6 ? 6 : 4,
  };
}
