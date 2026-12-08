'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateBtrfs } from '../invalidate';

/** Unmount a volume. */
export function useUnmountBtrfsVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string }) => api<unknown>('/server/backup/btrfs/unmount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
