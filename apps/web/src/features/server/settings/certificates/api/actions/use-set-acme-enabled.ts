'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Enable/disable the certbot renewal timer (the host's real ACME automation). */
export function useSetAcmeEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { enabled: boolean }) => api<{ ok: true }>('/server/certificates/acme', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.overview }),
  });
}
