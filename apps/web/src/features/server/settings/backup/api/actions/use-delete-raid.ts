'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Stop an array and free its drives; what it stored is lost. */
export function useDeleteRaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { array: string }) => withStepUp(() => api<unknown>('/server/backup/raid/delete', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
