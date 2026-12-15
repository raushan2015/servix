// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBackup } from '../invalidate';

/** Run a backup job now (background task with a live log). */
export function useRunBackupJob() {
  return useScopedMutation<{ id: string }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/jobs/run', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Run backup job ${input.id}`,
      }),
    (qc, serverId) => invalidateBackup(qc, serverId),
  );
}
