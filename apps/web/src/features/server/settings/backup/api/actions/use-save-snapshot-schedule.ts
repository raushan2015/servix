// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SnapshotSchedule, SnapshotTarget } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Add a snapshot schedule, or change the one with this id. */
export function useSaveSnapshotSchedule() {
  return useScopedMutation<SnapshotTarget & { id?: string; schedule: SnapshotSchedule['schedule']; time: string; weekday: number; keep: number; recursive?: boolean }, { id: string }>(
    (serverId, input) =>
      serverAwareApi<{ id: string }>(serverId, '/server/backup/snapshot-schedules', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'snapshot-schedule',
        remoteActionLabel: 'Save snapshot schedule',
      }),
    (qc, serverId) => invalidateSnapshotSchedules(qc, serverId),
  );
}
