'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Take a failed or spare drive out of an array. */
export function useRemoveRaidDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { array: string; device: string }) => withStepUp(() => api<unknown>('/server/backup/raid/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
