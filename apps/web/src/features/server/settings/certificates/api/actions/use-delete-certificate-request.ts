'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Delete a signing request and its private key from the host. */
export function useDeleteCertificateRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<{ ok: true }>('/server/certificates/csr/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.requests }),
  });
}
