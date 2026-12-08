'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Switch a swap area off for good; a swap file is deleted (background task). */
export function useRemoveSwap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string }) => withStepUp(() => api<HostTask>('/server/storage/swap/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
