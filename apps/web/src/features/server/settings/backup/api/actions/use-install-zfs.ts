'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateZfs } from '../invalidate';

/** Install the ZFS tools and load the kernel module (background task). */
export function useInstallZfs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<HostTask>('/server/backup/zfs/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateZfs(qc),
  });
}
