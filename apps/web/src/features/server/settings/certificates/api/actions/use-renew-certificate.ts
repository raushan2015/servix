'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HostTask } from '@servix/types';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Renew a certificate with its real issuer (certbot / tailscale). Returns the background task. */
export function useRenewCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<HostTask>('/server/certificates/renew', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.overview }),
  });
}
