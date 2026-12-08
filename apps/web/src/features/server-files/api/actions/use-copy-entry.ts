'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateFiles } from '../invalidate';

/** Copy into another folder. */
export function useCopyEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; to: string }) => api<{ path: string }>('/server/files/copy', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateFiles(qc),
  });
}
