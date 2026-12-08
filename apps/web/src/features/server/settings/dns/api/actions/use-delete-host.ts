'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Remove one mapping from /etc/hosts. */
export function useDeleteHost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { ip: string; hostname: string }) => withStepUp(() => api<{ ok: true }>('/server/dns/hosts/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'dns'] });
      void qc.invalidateQueries({ queryKey: ['server', 'network'] });
    },
  });
}
