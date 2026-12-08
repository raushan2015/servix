'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateLvm } from '../invalidate';

/** Unmount a logical volume. */
export function useUnmountLvmVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; volume: string }) => api<unknown>('/server/backup/lvm/volume/unmount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateLvm(qc),
  });
}
