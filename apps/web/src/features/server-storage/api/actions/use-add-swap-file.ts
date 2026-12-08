'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Make a swap file, switch it on and keep it on after a restart. */
export function useAddSwapFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path?: string; sizeBytes: number }) => withStepUp(() => api<{ path: string }>('/server/storage/swap/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
