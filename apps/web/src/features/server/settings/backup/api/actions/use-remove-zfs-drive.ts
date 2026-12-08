'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Take one side of a mirror, or a spare, out of a pool. */
export function useRemoveZfsDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string; device: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/device/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
