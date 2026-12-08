'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Remove a network. */
export function useRemoveNetwork() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => withStepUp(() => api<{ ok: true }>('/server/docker/networks/remove', { method: 'POST', body: JSON.stringify({ name }) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
