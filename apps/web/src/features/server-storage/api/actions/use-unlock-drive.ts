'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Open an encrypted drive with its passphrase and mount it. */
export function useUnlockDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { device: string; passphrase: string }) => api<{ mountPoint: string | null }>('/server/storage/encrypted/unlock', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
