// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBackup } from '../invalidate';

/** Restore one backup archive or snapshot (background task). */
export function useRestoreBackup() {
  return useScopedMutation<{ id: string; source: string }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/restore', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.source}:${input.id}`,
        remoteActionLabel: `Restore backup ${input.id}`,
      }),
    (qc, serverId) => invalidateBackup(qc, serverId),
  );
}
