'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateBtrfs } from '../invalidate';

/** Mount a volume (and at every start of the server). */
export function useMountBtrfsVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; mountPoint?: string }) => api<{ mountPoint: string }>('/server/backup/btrfs/mount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
