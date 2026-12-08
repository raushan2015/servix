'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Sign the server in to an image registry. */
export function useRegistryLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { host: string; username: string; password: string }) => withStepUp(() => api<{ ok: true }>('/server/docker/registries/login', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
