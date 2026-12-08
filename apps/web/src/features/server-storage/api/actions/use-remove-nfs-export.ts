'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Stop sharing a folder over NFS (the folder stays). */
export function useRemoveNfsExport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string }) => api<unknown>('/server/storage/nfs-exports/remove', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
