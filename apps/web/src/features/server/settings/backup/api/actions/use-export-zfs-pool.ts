'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Detach a pool cleanly so its drives can move to another server. */
export function useExportZfsPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/export', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
