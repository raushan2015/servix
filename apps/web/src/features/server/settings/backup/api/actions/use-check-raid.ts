'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Start a consistency check (scrub) of an array. */
export function useCheckRaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { array: string }) => withStepUp(() => api<unknown>('/server/backup/raid/check', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
