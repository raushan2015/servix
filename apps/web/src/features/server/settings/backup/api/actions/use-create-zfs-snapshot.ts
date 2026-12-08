'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateZfs } from '../invalidate';

/** Take a snapshot of a dataset. */
export function useCreateZfsSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { dataset: string; name?: string }) => api<{ name: string }>('/server/backup/zfs/snapshot/create', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateZfs(qc),
  });
}
