'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateBtrfs } from '../invalidate';

/** Install the Btrfs tools (background task). */
export function useInstallBtrfs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, never>) => withStepUp(() => api<HostTask>('/server/backup/btrfs/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
