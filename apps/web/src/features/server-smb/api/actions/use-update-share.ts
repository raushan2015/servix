'use client';

import type { SmbShare } from '@servix/types';
import type { smbShareSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Change (or rename) a share. */
export function useUpdateShare() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbShareSchema>) => withStepUp(() => api<SmbShare>('/server/smb/shares/update', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
