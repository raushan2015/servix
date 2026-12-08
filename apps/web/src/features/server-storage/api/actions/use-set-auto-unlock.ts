'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Have the server unlock a drive by itself at start-up (with a key file), or stop. */
export function useSetAutoUnlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { device: string; on: boolean; passphrase?: string }) => withStepUp(() => api<unknown>('/server/storage/encrypted/auto-unlock', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
