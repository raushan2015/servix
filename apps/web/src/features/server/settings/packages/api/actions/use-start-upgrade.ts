'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Upgrade every package (background task). */
export function useStartUpgrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<HostTask>('/server/updates/upgrade', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
