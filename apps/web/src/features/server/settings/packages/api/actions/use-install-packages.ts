'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidatePackages } from '../invalidate';

/** Install packages (background task with a live log). */
export function useInstallPackages() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { names: string[] }) => withStepUp(() => api<HostTask>('/server/packages/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidatePackages(qc),
  });
}
