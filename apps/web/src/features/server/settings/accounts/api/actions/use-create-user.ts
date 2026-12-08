'use client';

import type { HostUser } from '@servix/types';
import type { createUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Create a local account. */
export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof createUserSchema>) => withStepUp(() => api<HostUser>('/server/accounts/users', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
