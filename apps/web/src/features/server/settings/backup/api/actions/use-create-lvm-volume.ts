'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateLvm } from '../invalidate';

/** Create a logical volume, formatted and mounted when a file system is chosen. */
export function useCreateLvmVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; name: string; sizeBytes?: number | null; fsType?: 'ext4' | 'xfs' | 'btrfs' | null }) => api<{ path: string; mountPoint: string | null }>('/server/backup/lvm/volume/create', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateLvm(qc),
  });
}
