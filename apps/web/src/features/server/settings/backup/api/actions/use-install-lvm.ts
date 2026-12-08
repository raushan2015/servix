'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLvm } from '../invalidate';

/** Install the LVM tools (background task). */
export function useInstallLvm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<HostTask>('/server/backup/lvm/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLvm(qc),
  });
}
