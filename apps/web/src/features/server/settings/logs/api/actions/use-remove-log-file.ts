'use client';

import type { logCustomPathSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLogs } from '../invalidate';

/** Stop watching a custom log file. */
export function useRemoveLogFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof logCustomPathSchema>) => withStepUp(() => api<{ ok: true }>('/server/logs/custom/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLogs(qc),
  });
}
