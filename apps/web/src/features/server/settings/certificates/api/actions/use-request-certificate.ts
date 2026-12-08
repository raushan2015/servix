'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HostTask } from '@servix/types';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Request a new certificate with certbot (runs as a background task on the host). */
export function useRequestCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { domains: string[]; email?: string; challenge: 'http-01' | 'dns-01' | 'tls-alpn-01' }) =>
      withStepUp(() => api<HostTask>('/server/certificates/request', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.certificates.overview }),
  });
}
