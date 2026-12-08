'use client';

import type { RaidLevel } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRaid } from '../invalidate';

/** Build a new RAID array from free drives (they are erased). */
export function useCreateRaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { level: RaidLevel; devices: string[] }) => withStepUp(() => api<{ name: string }>('/server/backup/raid/create', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRaid(qc),
  });
}
