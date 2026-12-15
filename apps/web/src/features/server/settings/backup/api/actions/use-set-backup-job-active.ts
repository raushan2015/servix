// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBackup } from '../invalidate';

/** Pause or resume a backup job's schedule. */
export function useSetBackupJobActive() {
  return useScopedMutation<{ id: string; active: boolean }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/backup/jobs/active', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `${input.active ? 'Resume' : 'Pause'} backup job ${input.id}`,
      }),
    (qc, serverId) => invalidateBackup(qc, serverId),
  );
}
