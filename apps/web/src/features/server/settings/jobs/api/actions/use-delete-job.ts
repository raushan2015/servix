'use client';

import type { jobIdSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Delete a job and its run history. */
export function useDeleteJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof jobIdSchema>) => withStepUp(() => api<{ ok: true }>('/server/jobs/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateJobs(qc),
  });
}
