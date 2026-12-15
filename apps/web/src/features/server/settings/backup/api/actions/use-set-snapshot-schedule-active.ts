// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Pause or resume a snapshot schedule. */
export function useSetSnapshotScheduleActive() {
  return useScopedMutation<{ id: string; label?: string; active: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/snapshot-schedules/active', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.label ?? input.id,
        remoteActionLabel: `${input.active ? 'Resume' : 'Pause'} snapshot schedule ${input.label ?? input.id}`,
      }),
    (qc, serverId) => invalidateSnapshotSchedules(qc, serverId),
  );
}
