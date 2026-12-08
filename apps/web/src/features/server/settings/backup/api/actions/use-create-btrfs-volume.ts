'use client';

import type { BtrfsProfile } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Build a new Btrfs volume from free drives (they are erased) and mount it. */
export function useCreateBtrfsVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { label: string; profile: BtrfsProfile; devices: string[]; mountPoint?: string }) => withStepUp(() => api<{ uuid: string; mountPoint: string }>('/server/backup/btrfs/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
