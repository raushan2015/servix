'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateLvm } from '../invalidate';

/** Mount a logical volume (and at every start of the server). */
export function useMountLvmVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { group: string; volume: string }) => api<{ mountPoint: string }>('/server/backup/lvm/volume/mount', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateLvm(qc),
  });
}
