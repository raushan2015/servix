'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateFiles } from '../invalidate';

/** Rename a file or folder. */
export function useRenameEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; name: string }) => api<{ path: string }>('/server/files/rename', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateFiles(qc),
  });
}
