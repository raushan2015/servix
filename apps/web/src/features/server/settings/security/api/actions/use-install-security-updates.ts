'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Install security updates. */
export function useInstallSecurityUpdates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<HostTask>('/server/security/updates/install', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
