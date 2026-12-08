'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateZfs } from '../invalidate';

/** Create a dataset: a folder of the pool with its own limit, compression and snapshots. */
export function useCreateZfsDataset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { parent: string; name: string; compression?: string; quotaBytes?: number | null }) => api<{ name: string }>('/server/backup/zfs/dataset/create', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateZfs(qc),
  });
}
