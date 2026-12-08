'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Rename a container, change its restart policy and its memory / CPU limits (0 lifts a limit). */
export function useUpdateContainer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; label?: string; name?: string; restart?: string; memoryMb?: number; cpus?: number }) => api<{ ok: true }>('/server/docker/containers/update', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
