'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Import a pasted PEM certificate onto the host. */
export function useImportCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; pem: string }) => withStepUp(() => api<{ ok: true; path: string }>('/server/certificates/import', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.overview }),
  });
}
