'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Bring a pool found on the drives into use. */
export function useImportZfsPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; name: string; force?: boolean }) => withStepUp(() => api<unknown>('/server/backup/zfs/import', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
