'use client';

import type { smbDisconnectSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSmb } from '../invalidate';

/** End a client session. */
export function useDisconnectSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbDisconnectSchema>) => api<{ ok: true }>('/server/smb/connections/disconnect', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSmb(qc),
  });
}
