'use client';

import type { smbUserCreateSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** New Samba user. */
export function useCreateSmbUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbUserCreateSchema>) => withStepUp(() => api<{ ok: true }>('/server/smb/users', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
