'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Put a logical volume back to a snapshot; later changes are lost. */
export function useRollbackLvmSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; volume: string }) => withStepUp(() => api<unknown>('/server/backup/lvm/volume/rollback', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
