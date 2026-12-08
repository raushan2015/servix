'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Put a dataset back to a snapshot; later changes and snapshots are lost. */
export function useRollbackZfsSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { snapshot: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/snapshot/rollback', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
