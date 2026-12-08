'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Delete one repository entry. */
export function useDeleteRepo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<{ ok: true }>('/server/packages/repos/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
