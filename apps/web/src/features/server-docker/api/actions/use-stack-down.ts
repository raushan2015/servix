'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Take down a stack deployed from Servix (removes its containers). */
export function useStackDown() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => withStepUp(() => api<{ ok: true }>('/server/docker/stacks/down', { method: 'POST', body: JSON.stringify({ name }) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
