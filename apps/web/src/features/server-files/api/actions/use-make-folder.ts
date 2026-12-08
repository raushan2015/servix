'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateFiles } from '../invalidate';

/** New Folder. */
export function useMakeFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) => api<{ ok: true }>('/server/files/mkdir', { method: 'POST', body: JSON.stringify({ path }) }),
    onSuccess: () => invalidateFiles(qc),
  });
}
