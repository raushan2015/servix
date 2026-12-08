'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Add a free drive to a mounted volume (it is erased). */
export function useAddBtrfsDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; device: string }) => withStepUp(() => api<unknown>('/server/backup/btrfs/device/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
