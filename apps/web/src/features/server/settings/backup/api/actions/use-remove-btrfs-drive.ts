'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Take a drive out of a volume; its data moves to the others first (background task). */
export function useRemoveBtrfsDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; device: string }) => withStepUp(() => api<HostTask>('/server/backup/btrfs/device/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
