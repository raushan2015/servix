'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Add a free drive to a pool: as a mirror of a drive, in place of one, as a spare, or as more space. */
export function useAddZfsDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string; device: string; as: 'mirror' | 'replace' | 'spare' | 'stripe'; target?: string }) => withStepUp(() => api<unknown>('/server/backup/zfs/device/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
