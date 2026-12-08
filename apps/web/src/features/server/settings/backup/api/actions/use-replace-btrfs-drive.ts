'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Put a free drive in the place of one of the volume, or of a missing one (background task). */
export function useReplaceBtrfsDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; device: string; target?: string; devid?: number }) => withStepUp(() => api<HostTask>('/server/backup/btrfs/device/replace', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
