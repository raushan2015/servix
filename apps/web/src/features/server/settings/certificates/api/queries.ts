'use client';

import type { CertificateAuthoritiesOverview, CertificateRequest, CertificatesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useCertificatesOverview = () => useQuery({
  queryKey: qk.certificates.overview,
  queryFn: () => api<CertificatesOverview>('/server/certificates'),
});

/** The authorities this server trusts (its system trust store). */
export const useCertificateAuthorities = (enabled: boolean) => useQuery({
  queryKey: qk.certificates.authorities,
  queryFn: () => api<CertificateAuthoritiesOverview>('/server/certificates/authorities'),
  enabled,
});

/** The signing requests made on this server. */
export const useCertificateRequests = (enabled: boolean) => useQuery({
  queryKey: qk.certificates.requests,
  queryFn: () => api<CertificateRequest[]>('/server/certificates/csr'),
  enabled,
});
