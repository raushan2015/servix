'use client';

import type { smbGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSmb } from '../invalidate';

/** New group for share access. */
export function useCreateSmbGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbGroupSchema>) => api<{ ok: true }>('/server/smb/groups', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSmb(qc),
  });
}
