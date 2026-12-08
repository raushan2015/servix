'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Mark a drive of an array as failed, before taking it out. */
export function useFailRaidDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { array: string; device: string }) => withStepUp(() => api<unknown>('/server/backup/raid/fail', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
