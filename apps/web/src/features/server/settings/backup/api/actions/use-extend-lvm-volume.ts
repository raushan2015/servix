'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Make a logical volume larger; its file system grows with it. */
export function useExtendLvmVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; volume: string; addBytes?: number | null }) => withStepUp(() => api<unknown>('/server/backup/lvm/volume/extend', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
