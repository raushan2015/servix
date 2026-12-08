'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Install the OpenSSH server (background task). */
export function useInstallSsh() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<HostTask>('/server/remote-access/install', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
