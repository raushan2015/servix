'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateBtrfs } from '../invalidate';

/** Take a snapshot of a subvolume, or of the top level of the volume. */
export function useSnapshotBtrfsSubvolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; source?: string; path?: string; readOnly?: boolean }) => api<{ path: string }>('/server/backup/btrfs/subvolume/snapshot', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
