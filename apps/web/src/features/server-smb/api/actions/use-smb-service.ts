'use client';

import type { SmbService } from '@servix/types';
import type { smbServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSmb } from '../invalidate';

/** Start, stop or restart Samba. */
export function useSmbService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbServiceSchema>) => api<SmbService>('/server/smb/service', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSmb(qc),
  });
}
