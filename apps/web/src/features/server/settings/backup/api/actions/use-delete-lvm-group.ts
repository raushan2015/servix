'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Delete an empty volume group and free its drives. */
export function useDeleteLvmGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string }) => withStepUp(() => api<unknown>('/server/backup/lvm/group/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
