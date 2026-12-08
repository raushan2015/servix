'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Start / stop / restart all containers of a stack. */
export function useStackAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; action: 'start' | 'stop' | 'restart' }) => api<{ ok: true }>('/server/docker/stacks/action', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
