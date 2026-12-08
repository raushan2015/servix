'use client';

import type { SnapshotSchedule, SnapshotTarget } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Add a snapshot schedule, or change the one with this id. */
export function useSaveSnapshotSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SnapshotTarget & { id?: string; schedule: SnapshotSchedule['schedule']; time: string; weekday: number; keep: number; recursive?: boolean }) => api<{ id: string }>('/server/backup/snapshot-schedules', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSnapshotSchedules(qc),
  });
}
