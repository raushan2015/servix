'use client';

import type { ZfsLayout } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Build a new ZFS pool from free drives (they are erased). */
export function useCreateZfsPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; layout: ZfsLayout; devices: string[]; mountPoint?: string }) => withStepUp(() => api<{ name: string; mountPoint: string }>('/server/backup/zfs/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
