'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Pause or resume a snapshot schedule. */
export function useSetSnapshotScheduleActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; label?: string; active: boolean }) => api<unknown>('/server/backup/snapshot-schedules/active', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSnapshotSchedules(qc),
  });
}
