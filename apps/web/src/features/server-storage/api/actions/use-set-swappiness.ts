'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** How readily the kernel swaps, now and after a restart. */
export function useSetSwappiness() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { value: number }) => api<{ ok: true }>('/server/storage/swap/swappiness', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
