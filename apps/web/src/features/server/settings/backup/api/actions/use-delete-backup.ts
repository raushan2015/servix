// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBackup } from '../invalidate';

/** Delete one backup archive or snapshot. */
export function useDeleteBackup() {
  return useScopedMutation<{ id: string; source: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/backup/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.source}:${input.id}`,
        remoteActionLabel: `Delete backup ${input.id}`,
      }),
    (qc, serverId) => invalidateBackup(qc, serverId),
  );
}
