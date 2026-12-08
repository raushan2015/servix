'use client';

import type { deleteUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Delete an account. */
export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof deleteUserSchema>) => withStepUp(() => api<{ ok: true }>('/server/accounts/users/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
