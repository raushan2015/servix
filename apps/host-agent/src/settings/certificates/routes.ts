// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { certificatesOverview } from './scan.js';
import { addCertificateAuthority, certificateAuthorities, deleteCertificateAuthority } from './authorities.js';
import { certificateRequestFile, createCertificateRequest, deleteCertificateRequest, listCertificateRequests } from './csr.js';
import { acmeLogs, certificateFile, deleteCertificate, importCertificate, renewCertificate, requestCertificate, setAcmeEnabled, setCertAutoRenew } from './actions.js';

/** My Server › Settings › Certificates — the real certificates on this host. */
export function certificatesRoutes(): Routes {
  return {
    'GET /v1/certificates': () => certificatesOverview(),
    'GET /v1/certificates/file': ({ url }) => certificateFile(String(url.searchParams.get('id') ?? '')),
    'GET /v1/certificates/logs': () => acmeLogs(),
    'POST /v1/certificates/import': ({ body }) => importCertificate(body as { name?: string; pem?: string }),
    'POST /v1/certificates/renew': ({ body }) => renewCertificate(body as { id?: string }),
    'POST /v1/certificates/delete': ({ body }) => deleteCertificate(body as { id?: string }),
    'POST /v1/certificates/acme': ({ body }) => setAcmeEnabled(body as { enabled?: boolean }),
    'POST /v1/certificates/auto': ({ body }) => setCertAutoRenew(body as { id?: string; enabled?: boolean }),
    'GET /v1/certificates/authorities': () => certificateAuthorities(),
    'POST /v1/certificates/authorities': ({ body }) => addCertificateAuthority(body),
    'POST /v1/certificates/authorities/delete': ({ body }) => deleteCertificateAuthority(body),
    'GET /v1/certificates/csr': () => listCertificateRequests(),
    'GET /v1/certificates/csr/file': ({ url }) => certificateRequestFile(String(url.searchParams.get('id') ?? '')),
    'POST /v1/certificates/csr': ({ body }) => createCertificateRequest(body),
    'POST /v1/certificates/csr/delete': ({ body }) => deleteCertificateRequest(body),
    'POST /v1/certificates/request': ({ body }) => requestCertificate(body as { domains?: unknown; email?: unknown; challenge?: unknown }),
  };
}
