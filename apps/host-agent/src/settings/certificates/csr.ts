// Author: RAUSHAN KUMAR CHAUDHARY
import type { CertificateRequest } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';

/** One .csr (to send to the CA), .key (stays here, root only) and .json (what was asked) per request. */
const DIR = '/etc/servix/csr';
const NAME = /^(\*\.)?(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;
/** No "/", "+", "," or quotes: the value goes into an openssl subject string. */
const ORG = /^[A-Za-z0-9 .&'()-]{0,64}$/;
const KEYS = { 'rsa-2048': ['-newkey', 'rsa:2048'], 'rsa-4096': ['-newkey', 'rsa:4096'], 'ec-p256': ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1'] } as const;

const slug = (cn: string) => cn.toLowerCase().replace(/^\*\./, 'wildcard.').replace(/[^a-z0-9.-]/g, '-');

/** GET /v1/certificates/csr — the requests made on this server, newest first. */
export async function listCertificateRequests(): Promise<CertificateRequest[]> {
  const r = await hostCmd(['sh', '-c', 'for f in "$1"/*.json; do [ -f "$f" ] && { cat "$f"; echo; }; done 2>/dev/null; true', 'sh', DIR], 15_000);
  const out: CertificateRequest[] = [];
  for (const line of r.out.split('\n').filter(Boolean)) {
    try {
      out.push(JSON.parse(line) as CertificateRequest);
    } catch {
      /* a damaged description hides that one request, not the list */
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** POST /v1/certificates/csr — make a private key and a signing request for it with the host's openssl. */
export async function createCertificateRequest(body: Record<string, unknown>): Promise<CertificateRequest> {
  const commonName = typeof body.commonName === 'string' ? body.commonName.trim().toLowerCase() : '';
  if (!NAME.test(commonName)) throw bad('INVALID_INPUT', 'Common name: a host or domain name such as example.com or *.example.com');
  const san = [...new Set([commonName, ...(Array.isArray(body.san) ? body.san : []).map((s) => String(s).trim().toLowerCase()).filter(Boolean)])];
  const wrong = san.find((s) => !NAME.test(s));
  if (wrong != null || san.length > 50) throw bad('INVALID_INPUT', wrong != null ? `"${wrong}" is not a host or domain name` : 'At most 50 names');
  const organization = typeof body.organization === 'string' ? body.organization.trim() : '';
  if (!ORG.test(organization)) throw bad('INVALID_INPUT', 'Organization: letters, digits, spaces and . & \' ( ) - only');
  const country = typeof body.country === 'string' ? body.country.trim().toUpperCase() : '';
  if (country && !/^[A-Z]{2}$/.test(country)) throw bad('INVALID_INPUT', 'Country: the two-letter code, e.g. JP');
  const key = (typeof body.key === 'string' && body.key in KEYS ? body.key : 'rsa-2048') as CertificateRequest['key'];
  if ((await hostCmd(['sh', '-c', 'command -v openssl'])).code !== 0) throw new AgentError(422, 'OPENSSL_MISSING', 'openssl is not installed on this server');

  const id = slug(commonName);
  const base = `${DIR}/${id}`;
  if (await hostStat(`${base}.json`)) throw bad('ALREADY_EXISTS', `A request for ${commonName} already exists — delete it first (its private key would be replaced)`);
  await hostCmd(['sh', '-c', 'mkdir -p "$1" && chmod 700 "$1"', 'sh', DIR]);
  const subject = `${country ? `/C=${country}` : ''}${organization ? `/O=${organization}` : ''}/CN=${commonName}`;
  const r = await hostCmd(['openssl', 'req', '-new', ...KEYS[key], '-nodes', '-keyout', `${base}.key`, '-out', `${base}.csr`, '-subj', subject, '-addext', `subjectAltName=${san.map((s) => `DNS:${s}`).join(',')}`], 120_000);
  if (r.code !== 0) {
    await hostCmd(['rm', '-f', '--', `${base}.key`, `${base}.csr`]);
    throw new AgentError(422, 'COMMAND_FAILED', `openssl could not create the request: ${r.err.trim().split('\n').pop() ?? ''}`);
  }
  await hostCmd(['chmod', '600', `${base}.key`]);
  const request: CertificateRequest = { id, commonName, san, organization, key, createdAt: new Date().toISOString(), csrPath: `${base}.csr`, keyPath: `${base}.key` };
  await hostWrite(`${base}.json`, JSON.stringify(request), '600');
  return request;
}

async function byId(id: unknown): Promise<CertificateRequest> {
  const found = (await listCertificateRequests()).find((r) => r.id === id);
  if (!found) throw notFound('Certificate request');
  return found;
}

/** GET /v1/certificates/csr/file — the request itself (never the key). */
export async function certificateRequestFile(id: string): Promise<{ name: string; pem: string; path: string }> {
  const r = await byId(id);
  const pem = await hostRead(`${DIR}/${r.id}.csr`);
  if (!pem) throw notFound('Certificate request file');
  return { name: r.commonName, pem, path: `${DIR}/${r.id}.csr` };
}

/** POST /v1/certificates/csr/delete — the request and its private key. */
export async function deleteCertificateRequest(body: { id?: unknown }): Promise<{ ok: true }> {
  const r = await byId(body.id);
  const done = await hostCmd(['rm', '-f', '--', `${DIR}/${r.id}.csr`, `${DIR}/${r.id}.key`, `${DIR}/${r.id}.json`]);
  if (done.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `Could not delete the request: ${done.err.trim()}`);
  return { ok: true };
}
