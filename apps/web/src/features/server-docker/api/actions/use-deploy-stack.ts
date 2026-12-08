'use client';

import type { DeployStackInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Deploy a stack from a template, Git or pasted compose. */
export function useDeployStack() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DeployStackInput) => withStepUp(() => api<{ output: string; notes: string[] }>('/server/docker/stacks', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
