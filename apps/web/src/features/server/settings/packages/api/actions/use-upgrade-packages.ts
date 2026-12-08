'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Upgrade the named packages, or everything when the list is empty (background task). */
export function useUpgradePackages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { names: string[] }) => withStepUp(() => api<HostTask>('/server/packages/upgrade', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
