'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HostTask } from '@servix/types';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Delete a Let's Encrypt or imported certificate from the host. */
export function useDeleteCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<HostTask | { ok: true }>('/server/certificates/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.overview }),
  });
}
