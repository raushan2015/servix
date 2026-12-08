'use client';

import type { jobIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Run a job now, in the background. */
export function useRunJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof jobIdSchema>) => withStepUp(() => api<{ ok: true }>('/server/jobs/run', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateJobs(qc),
  });
}
