'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Create a network. */
export function useCreateNetwork() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; driver: string }) => api<{ ok: true }>('/server/docker/networks', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
