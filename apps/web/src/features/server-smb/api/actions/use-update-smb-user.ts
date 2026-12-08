'use client';

import type { smbUserUpdateSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Password, enabled state or groups of a Samba user. */
export function useUpdateSmbUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbUserUpdateSchema>) => withStepUp(() => api<{ ok: true }>('/server/smb/users/update', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
