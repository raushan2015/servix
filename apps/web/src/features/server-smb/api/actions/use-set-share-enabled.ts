'use client';

import type { SmbShare } from '@servix/types';
import type { smbShareEnableSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSmb } from '../invalidate';

/** Enable or disable a share. */
export function useSetShareEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbShareEnableSchema>) => api<SmbShare>('/server/smb/shares/enable', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSmb(qc),
  });
}
