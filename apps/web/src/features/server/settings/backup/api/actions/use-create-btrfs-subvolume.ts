'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateBtrfs } from '../invalidate';

/** Create a subvolume. */
export function useCreateBtrfsSubvolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; path: string }) => api<unknown>('/server/backup/btrfs/subvolume/create', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
