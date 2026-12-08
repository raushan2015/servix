'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Destroy a dataset with everything in it and its snapshots. */
export function useDestroyZfsDataset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { dataset: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/dataset/destroy', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
