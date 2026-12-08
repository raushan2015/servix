'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Create a named volume. */
export function useCreateVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<{ ok: true }>('/server/docker/volumes', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
