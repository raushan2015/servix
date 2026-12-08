'use client';

import type { BtrfsProfile, HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Spread the data evenly over the drives, or convert the volume to another profile (background task). */
export function useBalanceBtrfsVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; profile?: BtrfsProfile }) => withStepUp(() => api<HostTask>('/server/backup/btrfs/balance', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
