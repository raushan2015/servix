'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Take a schedule's snapshot now and tidy its old ones. */
export function useRunSnapshotSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; label?: string }) => api<{ ok: true; message: string }>('/server/backup/snapshot-schedules/run', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSnapshotSchedules(qc),
  });
}
