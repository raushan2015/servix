'use client';

import type { HostUser } from '@servix/types';
import type { userLockSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Disable or enable an account. */
export function useLockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof userLockSchema>) => withStepUp(() => api<HostUser>('/server/accounts/users/lock', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
