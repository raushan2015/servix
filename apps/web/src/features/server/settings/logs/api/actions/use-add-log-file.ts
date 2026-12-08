'use client';

import type { LogSource } from '@servix/types';
import type { logCustomPathSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateLogs } from '../invalidate';

/** Watch another log file (Custom Logs). */
export function useAddLogFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof logCustomPathSchema>) => withStepUp(() => api<LogSource>('/server/logs/custom', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateLogs(qc),
  });
}
