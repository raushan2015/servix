'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HostFileEntry } from '@servix/types';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Rewrite one /etc/hosts mapping in place. */
export function useUpdateHost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: HostFileEntry & { oldIp: string; oldHostname: string }) => withStepUp(() => api<{ ok: true }>('/server/dns/hosts/update', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'dns'] });
      void qc.invalidateQueries({ queryKey: ['server', 'network'] });
    },
  });
}
