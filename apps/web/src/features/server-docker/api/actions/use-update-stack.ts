'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Save a stack's compose file and apply it. */
export function useUpdateStack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; content: string }) => withStepUp(() => api<{ output: string }>('/server/docker/stacks/update', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
