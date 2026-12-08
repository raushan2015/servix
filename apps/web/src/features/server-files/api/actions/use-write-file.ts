'use client';

import type { FileContent } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

/** Save text (keeps the previous content as a version). */
export function useWriteFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; content: string; expectedModifiedAt?: string }) => withStepUp(() => api<FileContent>('/server/files/write', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateFiles(qc),
  });
}
