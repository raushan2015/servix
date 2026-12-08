'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateZfs } from '../invalidate';

/** Forget the error counts of a pool. */
export function useClearZfsPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string }) => api<unknown>('/server/backup/zfs/clear', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateZfs(qc),
  });
}
