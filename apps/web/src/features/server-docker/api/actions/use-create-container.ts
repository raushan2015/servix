'use client';

import type { CreateContainerInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Create + start a container (pulls the image when needed). */
export function useCreateContainer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateContainerInput) => withStepUp(() => api<{ id: string }>('/server/docker/containers', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
