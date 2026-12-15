// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSnapshotSchedules } from '../invalidate';

/** Take a schedule's snapshot now and tidy its old ones. */
export function useRunSnapshotSchedule() {
  return useScopedMutation<{ id: string; label?: string }, { ok: true; message: string }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; message: string }>(serverId, '/server/backup/snapshot-schedules/run', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.label ?? input.id,
        remoteActionLabel: `Run snapshot schedule ${input.label ?? input.id}`,
      }),
    (qc, serverId) => invalidateSnapshotSchedules(qc, serverId),
  );
}
