'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

/** Delete (files keep a restorable version). */
export function useDeleteEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => withStepUp(() => api<{ ok: true }>('/server/files/delete', { method: 'POST', body: JSON.stringify({ path }) })),
    onSuccess: () => invalidateFiles(qc),
  });
}
