'use client';

import type { HostGroup } from '@servix/types';
import type { groupMemberSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Add a user to a group. */
export function useAddGroupMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof groupMemberSchema>) => withStepUp(() => api<HostGroup>('/server/accounts/groups/members', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
