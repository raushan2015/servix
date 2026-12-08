'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Add an Ubuntu PPA with add-apt-repository (background task). */
export function useAddPpa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { ppa: string }) => withStepUp(() => api<HostTask>('/server/packages/repos/ppa', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
