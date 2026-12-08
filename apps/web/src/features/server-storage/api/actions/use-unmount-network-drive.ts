'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Unmount a network drive (it stays saved). */
export function useUnmountNetworkDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { mountPoint: string }) => api<unknown>('/server/storage/network-drives/unmount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
