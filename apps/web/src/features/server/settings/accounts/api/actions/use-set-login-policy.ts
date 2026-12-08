'use client';

import type { LoginPolicy } from '@servix/types';
import type { loginPolicySchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Password and login policy. */
export function useSetLoginPolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof loginPolicySchema>) => withStepUp(() => api<LoginPolicy>('/server/accounts/policy', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
