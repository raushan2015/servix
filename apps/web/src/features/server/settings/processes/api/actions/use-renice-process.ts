'use client';

import type { processReniceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateProcesses } from '../invalidate';

/** Change a process priority (nice). */
export function useReniceProcess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof processReniceSchema>) => withStepUp(() => api<{ ok: true }>('/server/processes/renice', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateProcesses(qc),
  });
}
