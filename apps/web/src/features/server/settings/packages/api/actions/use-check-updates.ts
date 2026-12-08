'use client';

import type { SystemUpdates } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Refresh the package index and count updates. */
export function useCheckUpdates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<SystemUpdates>('/server/updates/check', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
