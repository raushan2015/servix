'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HostFileEntry } from '@servix/types';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Add one mapping to /etc/hosts. */
export function useAddHost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: HostFileEntry) => withStepUp(() => api<{ ok: true }>('/server/dns/hosts/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'dns'] });
      void qc.invalidateQueries({ queryKey: ['server', 'network'] });
    },
  });
}
