'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Create a volume group from free drives (they are erased). */
export function useCreateLvmGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; devices: string[] }) => withStepUp(() => api<{ name: string }>('/server/backup/lvm/group/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
