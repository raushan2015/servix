'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Delete a snapshot. */
export function useDestroyZfsSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { snapshot: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/snapshot/destroy', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
