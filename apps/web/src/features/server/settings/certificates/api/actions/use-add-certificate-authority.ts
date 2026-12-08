'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Trust one more certificate authority on the host. */
export function useAddCertificateAuthority() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; pem: string }) => withStepUp(() => api<{ ok: true; path: string }>('/server/certificates/authorities', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.authorities }),
  });
}
