'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Unmount a network drive and forget it, its password included. */
export function useRemoveNetworkDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { mountPoint: string }) => withStepUp(() => api<unknown>('/server/storage/network-drives/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
