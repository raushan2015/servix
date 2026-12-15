// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Put a dataset back to a snapshot; later changes and snapshots are lost. */
export function useRollbackZfsSnapshot() {
  return useScopedMutation<{ snapshot: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/snapshot/rollback', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.snapshot,
        remoteActionLabel: `Rollback ZFS snapshot ${input.snapshot}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
