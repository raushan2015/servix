'use client';

import type { HostTask } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Restart Docker on the server. Where this panel itself runs in Docker it goes away for a moment and comes back. */
export function useRestartEngine() {
  return useMutation({
    mutationFn: () => withStepUp(() => api<HostTask>('/server/docker/engine/restart', { method: 'POST', body: '{}' })),
  });
}
