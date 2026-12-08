'use client';

import type { userPasswordSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Set a new password (sent once, never stored). */
export function useChangeUserPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof userPasswordSchema>) => withStepUp(() => api<{ ok: true }>('/server/accounts/users/password', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
