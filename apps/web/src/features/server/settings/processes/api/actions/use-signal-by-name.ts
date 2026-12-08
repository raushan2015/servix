'use client';

import type { ProcessSignalResult } from '@servix/types';
import type { processSignalByNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateProcesses } from '../invalidate';

/** Signal every process with this name (Kill by Name). */
export function useSignalByName() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof processSignalByNameSchema>) => withStepUp(() => api<ProcessSignalResult>('/server/processes/signal-name', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateProcesses(qc),
  });
}
