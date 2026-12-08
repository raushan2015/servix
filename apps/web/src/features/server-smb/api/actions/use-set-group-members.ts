'use client';

import type { smbGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSmb } from '../invalidate';

/** Replace the members of a group. */
export function useSetGroupMembers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbGroupSchema>) => api<{ ok: true }>('/server/smb/groups/members', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSmb(qc),
  });
}
