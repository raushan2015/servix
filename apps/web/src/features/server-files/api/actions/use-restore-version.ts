'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

/** Restore an earlier version. */
export function useRestoreVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; version: string }) => withStepUp(() => api<{ ok: true }>('/server/files/restore', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateFiles(qc),
  });
}
