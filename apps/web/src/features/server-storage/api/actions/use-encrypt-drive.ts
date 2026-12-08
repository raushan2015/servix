'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Erase a free drive and make it an encrypted one, mounted and ready. */
export function useEncryptDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { device: string; passphrase: string; fsType: 'ext4' | 'xfs' | 'btrfs'; label?: string; mountPoint?: string; autoUnlock: boolean }) => withStepUp(() => api<{ device: string; mountPoint: string }>('/server/storage/encrypted/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
