'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Forget the saved sign-in of a registry. */
export function useRegistryLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { host: string }) => api<{ ok: true }>('/server/docker/registries/logout', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
