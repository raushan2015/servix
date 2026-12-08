'use client';

import type { smbUserDeleteSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Remove a Samba user. */
export function useDeleteSmbUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbUserDeleteSchema>) => withStepUp(() => api<{ ok: true }>('/server/smb/users/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
