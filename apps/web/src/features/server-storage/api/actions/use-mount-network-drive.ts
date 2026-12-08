'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Mount a saved network drive that is not mounted now. */
export function useMountNetworkDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { mountPoint: string }) => api<unknown>('/server/storage/network-drives/mount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
