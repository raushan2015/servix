'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Add a free drive to a volume group (it is erased). */
export function useExtendLvmGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; device: string }) => withStepUp(() => api<unknown>('/server/backup/lvm/group/extend', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
