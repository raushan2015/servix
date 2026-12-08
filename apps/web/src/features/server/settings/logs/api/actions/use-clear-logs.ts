'use client';

import type { logSourceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLogs } from '../invalidate';

/** Delete Logs: empty the selected log. */
export function useClearLogs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof logSourceSchema>) => withStepUp(() => api<{ ok: true }>('/server/logs/clear', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLogs(qc),
  });
}
