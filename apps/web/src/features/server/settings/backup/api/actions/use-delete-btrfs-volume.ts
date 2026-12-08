'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Wipe every drive of an unmounted volume. */
export function useDeleteBtrfsVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string }) => withStepUp(() => api<unknown>('/server/backup/btrfs/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
