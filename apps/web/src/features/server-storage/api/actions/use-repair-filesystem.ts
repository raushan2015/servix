'use client';

import type { ExecResult } from '@servix/types';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Filesystem check that fixes errors. */
export function useRepairFilesystem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof storageDeviceSchema>) => withStepUp(() => api<ExecResult>('/server/storage/repair', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
