'use client';

import type { ExecResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Run one command inside a container (Terminal tab). */
export function useExecContainer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; command: string; name?: string }) => withStepUp(() => api<ExecResult>('/server/docker/containers/exec', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
