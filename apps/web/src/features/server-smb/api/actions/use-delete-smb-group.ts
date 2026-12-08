'use client';

import type { smbGroupNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Delete a group Servix created. */
export function useDeleteSmbGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbGroupNameSchema>) => withStepUp(() => api<{ ok: true }>('/server/smb/groups/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
