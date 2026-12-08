'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Take a drive out of a volume group; its data moves to the others first (background task). */
export function useReduceLvmGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; device: string }) => withStepUp(() => api<HostTask>('/server/backup/lvm/group/reduce', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
