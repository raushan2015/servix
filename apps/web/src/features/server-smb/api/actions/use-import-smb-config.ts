'use client';

import type { smbConfigSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Replace smb.conf (validated first). */
export function useImportSmbConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbConfigSchema>) => withStepUp(() => api<{ ok: true }>('/server/smb/config', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
