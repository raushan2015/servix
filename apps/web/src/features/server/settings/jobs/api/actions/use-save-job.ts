'use client';

import type { ScheduledJob } from '@servix/types';
import type { jobSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Create or update a scheduled job. */
export function useSaveJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof jobSchema>) => withStepUp(() => api<ScheduledJob>('/server/jobs', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateJobs(qc),
  });
}
