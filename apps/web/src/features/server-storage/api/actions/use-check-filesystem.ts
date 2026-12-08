'use client';

import type { ExecResult } from '@servix/types';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Read-only filesystem check. */
export function useCheckFilesystem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof storageDeviceSchema>) => api<ExecResult>('/server/storage/check', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
