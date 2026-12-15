// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Stop a snapshot schedule (the snapshots it took stay). */
export function useDeleteSnapshotSchedule() {
  return useScopedMutation<{ id: string; label?: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/snapshot-schedules/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.label ?? input.id,
        remoteActionLabel: `Delete snapshot schedule ${input.label ?? input.id}`,
      }),
    (qc, serverId) => invalidateSnapshotSchedules(qc, serverId),
  );
}
