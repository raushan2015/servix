// Author: RAUSHAN KUMAR CHAUDHARY
import { X509Certificate } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import type { CertificateAuthoritiesOverview, CertificateAuthority } from '@servix/types';
import { host } from '../../fs-util.js';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';

/** The bundle every TLS client on the host reads, by distribution family. */
const BUNDLES = ['/etc/ssl/certs/ca-certificates.crt', '/etc/pki/tls/certs/ca-bundle.crt', '/etc/ssl/ca-bundle.pem', '/etc/ssl/cert.pem'];
/** Where an administrator adds a CA, and the tool that rebuilds the bundle from it. */
const ANCHORS: { dir: string; update: string[] }[] = [
  { dir: '/usr/local/share/ca-certificates', update: ['update-ca-certificates'] }, // Debian, Ubuntu, Alpine
  { dir: '/etc/pki/ca-trust/source/anchors', update: ['update-ca-trust', 'extract'] }, // Fedora, RHEL
  { dir: '/etc/ca-certificates/trust-source/anchors', update: ['update-ca-trust', 'extract'] }, // Arch
  { dir: '/etc/pki/trust/anchors', update: ['update-ca-certificates'] }, // openSUSE
];

const BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
const field = (subject: string, key: string) => new RegExp(`(?:^|\\n)${key}=([^\\n]+)`).exec(subject)?.[1]?.trim() ?? '';
const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

async function anchors(): Promise<{ dir: string; update: string[] } | null> {
  for (const a of ANCHORS) {
    if ((await hostStat(a.dir))?.dir && (await hostCmd(['sh', '-c', 'command -v "$1"', 'sh', a.update[0]!])).code === 0) return a;
  }
  return null;
}

/** fingerprint → file, for the CAs added on this server. */
async function localAnchors(dir: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const name of await readdir(host(dir)).catch(() => [])) {
    if (!/\.(crt|pem|cer)$/i.test(name)) continue;
    const pem = (await hostRead(`${dir}/${name}`)) ?? '';
    for (const b of pem.match(BLOCK) ?? []) {
      try {
        map.set(new X509Certificate(b).fingerprint256, `${dir}/${name}`);
      } catch {
        /* not a certificate */
      }
    }
  }
  return map;
}

const idOf = (fingerprint: string) => fingerprint.replaceAll(':', '').slice(0, 32).toLowerCase();

/** GET /v1/certificates/authorities — the CAs this host trusts. */
export async function certificateAuthorities(): Promise<CertificateAuthoritiesOverview> {
  let store: string | null = null;
  let pem = '';
  for (const p of BUNDLES) {
    pem = (await hostRead(p)) ?? '';
    if (pem.includes('BEGIN CERTIFICATE')) {
      store = p;
      break;
    }
  }
  const a = await anchors();
  const local = a ? await localAnchors(a.dir) : new Map<string, string>();
  const seen = new Set<string>();
  const authorities: CertificateAuthority[] = [];
  const add = (block: string) => {
    try {
      const x = new X509Certificate(block);
      if (seen.has(x.fingerprint256)) return;
      seen.add(x.fingerprint256);
      const subject = x.subject ?? '';
      const left = Math.round((x.validToDate.getTime() - Date.now()) / 86_400_000);
      authorities.push({
        id: idOf(x.fingerprint256),
        name: field(subject, 'CN') || field(subject, 'OU') || field(subject, 'O') || 'Unnamed authority',
        organization: field(subject, 'O'),
        validTo: fmt(x.validToDate),
        status: left < 0 ? 'Expired' : left <= 30 ? 'Expiring' : 'Valid',
        daysRemaining: Math.max(0, left),
        local: local.has(x.fingerprint256),
      });
    } catch {
      /* an unreadable block is not an authority */
    }
  };
  for (const b of pem.match(BLOCK) ?? []) add(b);
  // An added CA the bundle has not picked up yet (the update tool failed) still shows, so it can be removed.
  for (const file of new Set(local.values())) for (const b of ((await hostRead(file)) ?? '').match(BLOCK) ?? []) add(b);
  authorities.sort((x, y) => Number(y.local) - Number(x.local) || x.name.localeCompare(y.name));
  return { store, anchors: a?.dir ?? null, authorities };
}

async function rebuild(a: { update: string[] }) {
  const r = await hostCmd(a.update, 120_000);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `${a.update.join(' ')} failed: ${(r.err || r.out).trim().split('\n').pop() ?? ''}`);
}

/** POST /v1/certificates/authorities — trust one more CA on this server. */
export async function addCertificateAuthority(body: { name?: unknown; pem?: unknown }): Promise<{ ok: true; path: string }> {
  const blocks = (typeof body.pem === 'string' ? body.pem : '').match(BLOCK);
  if (!blocks || blocks.length !== 1) throw bad('INVALID_INPUT', 'Paste exactly one CA certificate in PEM form (-----BEGIN CERTIFICATE-----)');
  let x: X509Certificate;
  try {
    x = new X509Certificate(blocks[0]!);
  } catch {
    throw bad('INVALID_PEM', 'The certificate could not be parsed');
  }
  if (!x.ca) throw bad('INVALID_PEM', 'This is not a CA certificate (it cannot sign other certificates), so trusting it would have no effect');
  if (x.validToDate.getTime() < Date.now()) throw bad('INVALID_PEM', 'This CA certificate has expired');
  const a = await anchors();
  if (!a) throw new AgentError(422, 'NOT_SUPPORTED', 'The trust store tool of this distribution was not found (update-ca-certificates or update-ca-trust)');
  if ((await certificateAuthorities()).authorities.some((c) => c.id === idOf(x.fingerprint256))) throw bad('ALREADY_EXISTS', 'This server already trusts that authority');
  const raw = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : field(x.subject ?? '', 'CN') || 'authority';
  const name = raw.replace(/[^\w.-]+/g, '_').replace(/^[._]+/, '').slice(0, 60) || 'authority';
  const file = `${a.dir}/servix-${name}.crt`;
  if (await hostStat(file)) throw bad('ALREADY_EXISTS', `An authority named "${name}" was already added — choose another name`);
  await hostWrite(file, `${blocks[0]}\n`);
  try {
    await rebuild(a);
  } catch (e) {
    await hostCmd(['rm', '-f', '--', file]);
    throw e;
  }
  return { ok: true, path: file };
}

/** POST /v1/certificates/authorities/delete — stop trusting a CA that was added on this server. */
export async function deleteCertificateAuthority(body: { id?: unknown }): Promise<{ ok: true }> {
  const a = await anchors();
  if (!a) throw new AgentError(422, 'NOT_SUPPORTED', 'The trust store tool of this distribution was not found');
  const file = [...(await localAnchors(a.dir))].find(([fp]) => idOf(fp) === body.id)?.[1];
  if (!file) throw notFound('Added authority');
  const r = await hostCmd(['rm', '-f', '--', file]);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Could not delete ${file}: ${r.err.trim()}`);
  await rebuild(a);
  return { ok: true };
}
