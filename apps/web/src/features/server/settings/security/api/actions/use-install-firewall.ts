'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Install ufw or firewalld. */
export function useInstallFirewall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<HostTask>('/server/security/firewall/install', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
