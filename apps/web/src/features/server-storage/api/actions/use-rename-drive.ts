'use client';

import type { driveAliasSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Friendly name for a drive. */
export function useRenameDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof driveAliasSchema>) => api<{ ok: true }>('/server/storage/alias', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
