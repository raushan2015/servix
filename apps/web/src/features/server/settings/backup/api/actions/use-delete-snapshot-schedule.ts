'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Stop a snapshot schedule (the snapshots it took stay). */
export function useDeleteSnapshotSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; label?: string }) => api<unknown>('/server/backup/snapshot-schedules/delete', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSnapshotSchedules(qc),
  });
}
