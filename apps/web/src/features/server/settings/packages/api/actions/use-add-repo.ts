'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Add a package repository to the host's package manager. */
export function useAddRepo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { url: string; name?: string; type?: string; suites?: string[]; components?: string[]; key?: string }) => withStepUp(() => api<{ ok: true }>('/server/packages/repos/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
