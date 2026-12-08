'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateZfs } from '../invalidate';

/** Change the size limit or the compression of a dataset. */
export function useUpdateZfsDataset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { dataset: string; compression?: string; quotaBytes?: number | null }) => api<unknown>('/server/backup/zfs/dataset/update', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateZfs(qc),
  });
}
