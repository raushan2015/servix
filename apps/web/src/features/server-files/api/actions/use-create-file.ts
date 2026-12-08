'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateFiles } from '../invalidate';

/** New File (empty). */
export function useCreateFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => api<{ ok: true }>('/server/files/create', { method: 'POST', body: JSON.stringify({ path }) }),
    onSuccess: () => invalidateFiles(qc),
  });
}
