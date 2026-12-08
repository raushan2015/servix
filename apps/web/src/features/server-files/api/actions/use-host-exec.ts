'use client';

import type { ExecResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

/** Run one shell command on the server, in a folder (Terminal). */
export function useHostExec() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { command: string; cwd: string }) => withStepUp(() => api<ExecResult>('/server/files/exec', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateFiles(qc),
  });
}
