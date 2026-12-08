'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Unmount and lock an encrypted drive. */
export function useLockDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { device: string }) => api<unknown>('/server/storage/encrypted/lock', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
