'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Change one repository's URL, suites, components or key. */
export function useUpdateRepo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { url: string; name?: string; type?: string; suites?: string[]; components?: string[]; key?: string } & { id: string }) => withStepUp(() => api<{ ok: true }>('/server/packages/repos/update', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
