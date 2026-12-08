'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Lock an encrypted drive and wipe it: the data is gone and the drive is free again. */
export function useEraseEncryptedDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { device: string }) => withStepUp(() => api<unknown>('/server/storage/encrypted/erase', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
