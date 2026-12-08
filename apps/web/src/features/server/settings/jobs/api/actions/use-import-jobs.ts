'use client';

import type { jobImportSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateJobs } from '../invalidate';

/** Import jobs from this page's export or crontab lines. */
export function useImportJobs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof jobImportSchema>) => withStepUp(() => api<{ imported: number }>('/server/jobs/import', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateJobs(qc),
  });
}
