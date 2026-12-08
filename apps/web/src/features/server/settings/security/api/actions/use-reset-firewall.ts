'use client';

import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Delete every ufw rule and turn it off (rolled back unless confirmed). */
export function useResetFirewall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<NetPending>('/server/security/firewall/reset', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
