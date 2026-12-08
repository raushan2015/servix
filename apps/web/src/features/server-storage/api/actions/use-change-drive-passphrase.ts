'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Replace the passphrase of an encrypted drive. */
export function useChangeDrivePassphrase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { device: string; current: string; next: string }) => withStepUp(() => api<unknown>('/server/storage/encrypted/passphrase', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
