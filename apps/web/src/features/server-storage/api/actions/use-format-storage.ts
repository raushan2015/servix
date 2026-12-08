'use client';

import type { formatStorageSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateStorage } from '../invalidate';

/** Format a partition or a whole drive. */
export function useFormatStorage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof formatStorageSchema>) => withStepUp(() => api<{ device: string }>('/server/storage/format', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateStorage(qc),
  });
}
