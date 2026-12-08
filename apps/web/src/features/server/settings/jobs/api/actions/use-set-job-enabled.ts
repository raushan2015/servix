'use client';

import type { ScheduledJob } from '@servix/types';
import type { jobEnableSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Enable or disable a job. */
export function useSetJobEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof jobEnableSchema>) => withStepUp(() => api<ScheduledJob>('/server/jobs/enable', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateJobs(qc),
  });
}
