'use client';

import type { HostUser } from '@servix/types';
import type { updateUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Change full name, shell, groups or sudo. */
export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof updateUserSchema>) => withStepUp(() => api<HostUser>('/server/accounts/users/update', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
