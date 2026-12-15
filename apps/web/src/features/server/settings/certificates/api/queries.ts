// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateAuthoritiesOverview, CertificateRequest, CertificatesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useCertificatesOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.certificates.overview),
    queryFn: () => api<CertificatesOverview>('/server/certificates'),
    enabled: !!activeId,
  });
};

/** The authorities this server trusts (its system trust store). */
export const useCertificateAuthorities = (enabled: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.certificates.authorities),
    queryFn: () => api<CertificateAuthoritiesOverview>('/server/certificates/authorities'),
    enabled: !!activeId && enabled,
  });
};

/** The signing requests made on this server. */
export const useCertificateRequests = (enabled: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.certificates.requests),
    queryFn: () => api<CertificateRequest[]>('/server/certificates/csr'),
    enabled: !!activeId && enabled,
  });
};
