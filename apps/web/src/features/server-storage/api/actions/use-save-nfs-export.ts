'use client';

import type { NfsExportClient, NfsSquash } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Share a folder over NFS, or change who may mount it. */
export function useSaveNfsExport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; clients: NfsExportClient[]; squash: NfsSquash; create?: boolean }) => withStepUp(() => api<unknown>('/server/storage/nfs-exports/save', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
