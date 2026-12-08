'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Start the NFS server (and keep it on after a restart), or stop it. */
export function useSetNfsServer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { on: boolean }) => withStepUp(() => api<unknown>('/server/storage/nfs-exports/server', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
