// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Delete a snapshot. */
export function useDestroyZfsSnapshot() {
  return useScopedMutation<{ snapshot: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/snapshot/destroy', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.snapshot,
        remoteActionLabel: `Destroy ZFS snapshot ${input.snapshot}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
