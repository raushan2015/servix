'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateFiles } from '../invalidate';

/** Move into another folder. */
export function useMoveEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; to: string }) => api<{ path: string }>('/server/files/move', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateFiles(qc),
  });
}
