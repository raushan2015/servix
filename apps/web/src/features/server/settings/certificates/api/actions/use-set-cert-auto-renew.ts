'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Per-certificate auto-renew (Let's Encrypt: the renewal config on the host). */
export function useSetCertAutoRenew() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; enabled: boolean }) => api<{ ok: true }>('/server/certificates/auto', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.overview }),
  });
}
