'use client';

import type { smbShareNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Stop sharing a folder (files stay). */
export function useDeleteShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbShareNameSchema>) => withStepUp(() => api<{ ok: true }>('/server/smb/shares/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
