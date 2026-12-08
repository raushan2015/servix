'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CertificateRequest } from '@servix/types';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Make a private key and a signing request (CSR) on the host. */
export function useCreateCertificateRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { commonName: string; san: string[]; organization?: string; country?: string; key: CertificateRequest['key'] }) => withStepUp(() => api<CertificateRequest>('/server/certificates/csr', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.requests }),
  });
}
