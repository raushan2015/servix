'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Power the server off. */
export function useShutdownServer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<{ ok: true; inSeconds: number }>('/server/system/shutdown', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
