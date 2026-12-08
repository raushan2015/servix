'use client';

import type { ProcessSignalResult } from '@servix/types';
import type { processSignalSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateProcesses } from '../invalidate';

/** Send a signal (terminate, kill, stop…) to processes. */
export function useSignalProcesses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof processSignalSchema>) => withStepUp(() => api<ProcessSignalResult>('/server/processes/signal', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateProcesses(qc),
  });
}
