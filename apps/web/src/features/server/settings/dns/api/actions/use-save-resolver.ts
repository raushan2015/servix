'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DnsResolverSettings } from '@servix/types';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Save the systemd-resolved options (DoT, DNSSEC, LLMNR, mDNS, cache) and restart the resolver. */
export function useSaveResolver() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<Omit<DnsResolverSettings, 'supported'>>) => withStepUp(() => api<{ ok: true }>('/server/dns/resolver', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'dns'] });
      void qc.invalidateQueries({ queryKey: ['server', 'network'] });
    },
  });
}
