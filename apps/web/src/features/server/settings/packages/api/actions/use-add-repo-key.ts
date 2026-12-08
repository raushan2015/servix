'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Trust a repository signing key (pasted, or fetched on the host from an https URL). */
export function useAddRepoKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; text?: string; url?: string }) => withStepUp(() => api<{ ok: true; path: string | null }>('/server/packages/keys/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
