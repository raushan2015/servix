'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Synchronize the clock now. */
export function useSyncTime() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<{ ok: true }>('/server/time/sync', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
