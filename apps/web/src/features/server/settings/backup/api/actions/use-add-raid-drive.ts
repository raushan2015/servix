'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Add a free drive to an array: it replaces a missing drive or waits as a spare. */
export function useAddRaidDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { array: string; device: string }) => withStepUp(() => api<unknown>('/server/backup/raid/add', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
