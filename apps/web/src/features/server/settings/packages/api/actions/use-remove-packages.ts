'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Remove packages; `purge` also deletes their configuration (background task). */
export function useRemovePackages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { names: string[]; purge?: boolean }) => withStepUp(() => api<HostTask>('/server/packages/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
