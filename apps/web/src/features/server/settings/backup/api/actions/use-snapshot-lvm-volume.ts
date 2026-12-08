'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateLvm } from '../invalidate';

/** Take a snapshot of a logical volume. */
export function useSnapshotLvmVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; volume: string }) => api<{ name: string }>('/server/backup/lvm/volume/snapshot', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateLvm(qc),
  });
}
