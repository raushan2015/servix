'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Set the system's upstream DNS servers and search domains (written by the host agent to the real config). */
export function useSetDns() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { servers: string[]; searchDomains?: string[] }) => withStepUp(() => api<{ ok: true }>('/server/dns/config', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'dns'] });
      void qc.invalidateQueries({ queryKey: ['server', 'network'] });
    },
  });
}
