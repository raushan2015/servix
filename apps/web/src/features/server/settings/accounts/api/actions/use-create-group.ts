'use client';

import type { HostGroup } from '@servix/types';
import type { createGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Create a group. */
export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof createGroupSchema>) => withStepUp(() => api<HostGroup>('/server/accounts/groups', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
