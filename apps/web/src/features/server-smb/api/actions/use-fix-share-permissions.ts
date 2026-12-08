'use client';

import type { smbShareNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Set folder permissions to match the share. */
export function useFixSharePermissions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbShareNameSchema>) => withStepUp(() => api<{ result: string }>('/server/smb/shares/permissions', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
