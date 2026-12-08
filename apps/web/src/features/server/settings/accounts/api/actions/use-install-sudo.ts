'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Install sudo (background task). */
export function useInstallSudo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<HostTask>('/server/accounts/sudo/install', { method: 'POST', body: '{}' })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
