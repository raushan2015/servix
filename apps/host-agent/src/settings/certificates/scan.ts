// Author: RAUSHAN KUMAR CHAUDHARY
import { X509Certificate, createPublicKey } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { host } from '../../fs-util.js';
import type { CertificateInfo, CertificatesOverview } from '@servix/types';
import { notFound } from '../../http.js';
import { hostCmd } from '../../host-cmd.js';
import { certbotPath, renewalSchedule } from './schedule.js';

export interface ChainLink {
  title: string;
  type: string;
  valid: string;
}

export interface ScannedCert extends CertificateInfo {
  /** Absolute path of the file the leaf certificate lives in (chain included). */
  path: string;
  /** Where the certificate came from: letsencrypt (certbot), tailscale, ssl (generic /etc/ssl) or import. */
  source: 'letsencrypt' | 'tailscale' | 'system' | 'import';
  /** certbot's name for a Let's Encrypt certificate (its folder under /etc/letsencrypt/live). */
  lineage?: string;
  /** The full PEM chain as read from disk, when the caller needs to view/download it. */
  pem: string;
  /** Parsed trust chain: leaf first, then intermediates, root last. */
  chain: ChainLink[];
}

/** Every CERTIFICATE block of a file → { title, type, valid } links (leaf first). */
function parseChain(pem: string, leafName: string): ChainLink[] {
  const blocks = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [];
  const links: ChainLink[] = [];
  blocks.forEach((b, i) => {
    try {
      const x = new X509Certificate(b);
      links.push({
        title: (i === 0 && leafName) || cn(x.subject ?? '') || `Certificate ${i + 1}`,
        // A root signs itself; files usually stop at the last intermediate.
        type: i === 0 ? 'Your Certificate' : x.subject === x.issuer ? 'Root Certificate' : 'Intermediate Certificate',
        valid: `${fmt(x.validFromDate)} – ${fmt(x.validToDate)}`,
      });
    } catch {
      /* unparsable block stays out of the chain */
    }
  });
  return links.length ? links : leafName ? [{ title: leafName, type: 'Your Certificate', valid: 'single certificate' }] : [];
}

const MAX_FILE = 512 * 1024;

/** Directories whose files are known leaf-certificate stores to scan explicitly. */
const EXPLICIT_DIRS = [
  { dir: '/etc/ssl/certs', source: 'system' as const },
  { dir: '/etc/pki/tls/certs', source: 'system' as const },
  { dir: '/etc/x509', source: 'system' as const },
  { dir: '/etc/certs', source: 'system' as const },
  { dir: '/etc/docker/certs.d', source: 'system' as const },
  { dir: '/var/lib/tailscale/certs', source: 'tailscale' as const },
  { dir: '/etc/servix/certs', source: 'import' as const },
];

/** System CA stores: never listed as server certificates. */
const CA_STORES = ['/etc/ssl/certs/ca-certificates.crt', '/etc/pki/fwupd', '/etc/pki/fwupd-metadata', '/etc/chrony'];

const days = (d: Date) => Math.round((d.getTime() - Date.now()) / 86_400_000);
const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** CN= value from an X509 subject/issuer line, or the whole line. */
const cn = (s: string) => /(?:^|[\n,]\s*)CN\s*=\s*([^\n,]+)/i.exec(s.replace(/\n/g, ', '))?.[1]?.trim() ?? s.replace(/\n/g, ', ');
/** OU/O for issuers whose CN is generic ("R11" stays "R11", but "Let's Encrypt" names show O). */
const issuerName = (issuer: string) => {
  const line = issuer.replace(/\n/g, ', ');
  const name = cn(issuer);
  const o = /(?:^|,\s?)O\s*=\s*([^,]+)/i.exec(line)?.[1]?.trim();
  return name && o && !name.includes(o) && /R\d|E\d/.test(name) ? `${o} (${name})` : name;
};

function keyInfo(cert: X509Certificate): string {
  try {
    const key = cert.publicKey; // already a KeyObject
    const details = key.asymmetricKeyDetails as { modulusLength?: number; bitLength?: number; namedCurve?: string } | undefined;
    const bits = details?.modulusLength ?? details?.bitLength ?? null;
    const curve = details?.namedCurve ? ` ${String(details.namedCurve).replace(/^prime/, 'P-').replace(/v1$/, '')}` : '';
    const kind = key.asymmetricKeyType === 'rsa' ? 'RSA' : key.asymmetricKeyType === 'ec' ? `ECDSA${curve}` : key.asymmetricKeyType === 'ed25519' ? 'Ed25519' : key.asymmetricKeyType === 'dsa' ? 'DSA' : String(key.asymmetricKeyType ?? 'Key').toUpperCase();
    return bits ? `${kind} ${bits}` : kind;
  } catch {
    return 'Unknown';
  }
}

/** One PEM file → leaf certificate info (the first cert in the file). */
async function parseCertFile(path: string, source: ScannedCert['source'], lineage?: string, renews = false): Promise<ScannedCert | null> {
  try {
    const s = await stat(host(path));
    if (!s.isFile() || s.size > MAX_FILE) return null;
    const pem = await readFile(host(path), 'utf8');
    if (!pem.includes('BEGIN CERTIFICATE')) return null;
    const first = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/.exec(pem);
    if (!first) return null;
    const x = new X509Certificate(first[0]);
    if (x.ca) return null; // a CA, not a server certificate
    const from = x.validFromDate;
    const to = x.validToDate;
    const left = days(to);
    const san = (x.subjectAltName?.split(',').map((e) => /^DNS:(.+)/i.exec(e.trim())?.[1] ?? e.trim()) ?? []).filter(Boolean);
    // Newer Let's Encrypt certificates have no subject at all: the names are in the SAN list only.
    const subject = x.subject ?? '';
    const name = cn(subject) || san[0] || lineage || basename(path);
    return {
      id: Buffer.from(`${x.fingerprint256}:${path}`).toString('base64url').slice(0, 40),
      name,
      issuer: issuerName(x.issuer) || 'Unknown',
      type: keyInfo(x),
      validFrom: fmt(from),
      validTo: fmt(to),
      status: left < 0 ? 'Expired' : left <= 30 ? 'Expiring' : 'Valid',
      daysRemaining: Math.max(0, left),
      // Tailscale renews its own; a Let's Encrypt one renews when certbot has its settings and the schedule is on.
      autoRenew: source === 'tailscale' || (source === 'letsencrypt' && renews),
      service:
        source === 'tailscale' ? 'Tailscale (HTTPS)'
        : source === 'import' ? 'Imported'
        // Web servers point at the files in the certificate's folder (fullchain.pem, privkey.pem).
        : await serviceUsing(lineage ? `/etc/letsencrypt/live/${lineage}/` : path),
      serialNumber: x.serialNumber.replace(/(..)(?=.)/g, '$1:').toLowerCase(),
      subject: subject.replace(/\n/g, ', ') || '(none — names are in the SAN list)',
      san: san.length ? san : [name],
      path,
      source,
      lineage,
      pem,
      chain: parseChain(pem, name),
    };
  } catch {
    return null;
  }
}

/** Which service on this host references the certificate path in its config. */
async function serviceUsing(path: string): Promise<string> {
  const dirs: [string, string][] = [
    ['/etc/nginx', 'Nginx'],
    ['/etc/apache2', 'Apache'],
    ['/etc/httpd', 'Apache'],
    ['/etc/caddy', 'Caddy'],
    ['/etc/haproxy', 'HAProxy'],
    ['/etc/docker', 'Docker'],
    ['/etc/postfix', 'Postfix'],
    ['/etc/dovecot', 'Dovecot'],
    ['/etc/openvpn', 'OpenVPN'],
    ['/etc/cockpit', 'Cockpit'],
  ];
  const r = await hostCmd(['sh', '-c', 'p=$1; shift; grep -rlF -- "$p" "$@" 2>/dev/null | head -n 20', 'sh', path, ...dirs.map(([d]) => d)], 8000);
  const hits = r.out.split('\n').filter(Boolean);
  const used = [...new Set(dirs.filter(([d]) => hits.some((h) => h.startsWith(`${d}/`))).map(([, label]) => label))];
  return used.length ? used.join(', ') : 'Not in use';
}

/** Leaf certificates on this host: explicit stores first, then a bounded sweep for stray .crt/.pem/.cer files. */
export async function scanCertificates(): Promise<ScannedCert[]> {
  const sig = await signature();
  if (cached && cached.sig === sig && Date.now() - cached.at < 5000) return cached.certs;
  const files = new Map<string, ScannedCert['source']>();
  const certs: ScannedCert[] = [];

  // Let's Encrypt (certbot): one folder per certificate under live/, its files are links into archive/.
  const schedule = await renewalSchedule();
  for (const e of await readdir(host('/etc/letsencrypt/live'), { withFileTypes: true }).catch(() => [])) {
    if (!e.isDirectory()) continue;
    const renews = schedule.on && !!(await stat(host(`/etc/letsencrypt/renewal/${e.name}.conf`)).catch(() => null));
    const c = (await parseCertFile(`/etc/letsencrypt/live/${e.name}/fullchain.pem`, 'letsencrypt', e.name, renews)) ?? (await parseCertFile(`/etc/letsencrypt/live/${e.name}/cert.pem`, 'letsencrypt', e.name, renews));
    if (c) certs.push(c);
  }

  for (const { dir, source } of EXPLICIT_DIRS) {
    let entries: import('node:fs').Dirent[] = [];
    try {
      entries = await readdir(host(dir), { withFileTypes: true });
    } catch {
      continue; // not every distro has every dir
    }
    for (const e of entries) {
      const full = e.isFile() && /\.(crt|pem|cer)$/i.test(e.name) ? join(dir, e.name) : null;
      if (full) files.set(full, source);
    }
  }

  // Stray certificates elsewhere (tailscale-style app stores, /opt installs…)
  const r = await hostCmd([
    'find',
    '/etc',
    '/var/lib',
    '/opt',
    '/srv',
    '-maxdepth',
    '4',
    '(',
    '-name',
    '*.crt',
    '-o',
    '-name',
    '*.pem',
    '-o',
    '-name',
    '*.cer',
    ')',
    '-not',
    '-path',
    '/etc/ssl/certs/*',
    '-not',
    '-path',
    '/var/lib/docker/*',
    '-not',
    '-path',
    '/var/lib/containers/*',
    '-not',
    '-path',
    '/etc/letsencrypt/*',
    '-not',
    '-path',
    '/etc/pki/*',
    '-not',
    '-path',
    '/etc/chrony/*',
    '-not',
    '-path',
    '*/ca-certificates*',
    '-type',
    'f',
  ], 20_000);
  for (const line of r.out.trim().split('\n')) {
    if (line && !CA_STORES.some((c) => line.startsWith(c)) && !files.has(line)) files.set(line, 'system');
  }

  const seen = new Set<string>(certs.map((c) => c.serialNumber + c.name));
  for (const [file, source] of files) {
    const c = await parseCertFile(file, source);
    if (c && !seen.has(c.serialNumber + c.name)) {
      seen.add(c.serialNumber + c.name);
      certs.push(c);
    }
  }
  certs.sort((a, b) => a.daysRemaining - b.daysRemaining || a.name.localeCompare(b.name));
  cached = { at: Date.now(), sig, certs };
  return certs;
}

/** One scan serves the list and the lookups that follow it; every change drops it. */
let cached: { at: number; sig: string; certs: ScannedCert[] } | null = null;

/** Changes whenever certbot, Tailscale or an import adds, renews or removes a certificate (a background task may have). */
async function signature(): Promise<string> {
  const dirs = ['/etc/letsencrypt/live', '/etc/letsencrypt/renewal', '/var/lib/tailscale/certs', '/etc/servix/certs'];
  for (const e of await readdir(host(dirs[0]!), { withFileTypes: true }).catch(() => [])) if (e.isDirectory()) dirs.push(`${dirs[0]}/${e.name}`);
  return (await Promise.all(dirs.map((d) => stat(host(d)).then((x) => x.mtimeMs, () => 0)))).join(',');
}
export const forgetCertificates = () => {
  cached = null;
};

/** certbot presence and account details, when installed. */
async function acme(): Promise<CertificatesOverview['acme']> {
  const installed = !!(await certbotPath());
  const schedule = await renewalSchedule();
  let email = '';
  if (installed) {
    const cli = await hostCmd(['sh', '-c', 'cat /etc/letsencrypt/cli.ini 2>/dev/null']);
    email = /^\s*email\s*=\s*(\S+)/m.exec(cli.out)?.[1] ?? '';
  }
  // "Enabled" is the renewal schedule being on, not certbot merely being installed.
  return { enabled: installed && schedule.on, installed, schedule: schedule.by, email: email || 'Not configured', challengeType: 'HTTP-01', domains: [] };
}

/** GET /v1/certificates — every certificate and its real state on this host. */
export async function certificatesOverview(): Promise<Omit<CertificatesOverview, 'acme'> & { acme: CertificatesOverview['acme']; certificates: ScannedCert[] }> {
  const [certs, acmeInfo] = await Promise.all([scanCertificates(), acme()]);
  const allNames = [...new Set(certs.flatMap((c) => c.san))];
  return {
    summary: {
      total: certs.length,
      validCount: certs.filter((c) => c.status === 'Valid').length,
      expiringCount: certs.filter((c) => c.status === 'Expiring').length,
      expiredCount: certs.filter((c) => c.status === 'Expired').length,
      domainsCovered: allNames.length,
      domainsList: allNames.slice(0, 3).join(', ') + (allNames.length > 3 ? ' ...' : ''),
    },
    certificates: certs,
    // The names certbot holds certificates for.
    acme: { ...acmeInfo, domains: [...new Set(certs.filter((c) => c.source === 'letsencrypt').flatMap((c) => c.san))] },
  };
}

/** One certificate by id (for view/download/renew). */
export async function certById(id: string): Promise<ScannedCert> {
  const c = (await scanCertificates()).find((x) => x.id === id);
  if (!c) throw notFound('Certificate');
  return c;
}
