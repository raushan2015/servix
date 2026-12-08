'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Clear the download cache, old leftovers or unused dependencies (background task). */
export function useCleanupPackages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { what: 'cache' | 'old' | 'unused' }) => withStepUp(() => api<HostTask>('/server/packages/cleanup', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
