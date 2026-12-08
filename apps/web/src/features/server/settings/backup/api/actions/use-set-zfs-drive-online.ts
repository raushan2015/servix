'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Switch a drive of a pool off (before pulling it out) or on again. */
export function useSetZfsDriveOnline() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string; device: string; online: boolean }) => withStepUp(() => api<unknown>('/server/backup/zfs/device/online', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
