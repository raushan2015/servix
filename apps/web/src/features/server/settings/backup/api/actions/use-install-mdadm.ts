'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Install mdadm, the tool that builds and repairs arrays (background task). */
export function useInstallMdadm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<HostTask>('/server/backup/raid/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
