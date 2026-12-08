'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Destroy a pool; everything stored on it is lost. */
export function useDestroyZfsPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/destroy', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
