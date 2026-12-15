// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Destroy a pool; everything stored on it is lost. */
export function useDestroyZfsPool() {
  return useScopedMutation<{ pool: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/destroy', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.pool,
        remoteActionLabel: `Destroy ZFS pool ${input.pool}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
