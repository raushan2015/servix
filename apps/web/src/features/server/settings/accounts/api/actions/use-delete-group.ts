'use client';

import type { groupNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Delete a group. */
export function useDeleteGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof groupNameSchema>) => withStepUp(() => api<{ ok: true }>('/server/accounts/groups/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
