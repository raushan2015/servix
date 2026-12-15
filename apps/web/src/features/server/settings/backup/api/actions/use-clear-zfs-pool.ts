// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Forget the error counts of a pool. */
export function useClearZfsPool() {
  return useScopedMutation<{ pool: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/clear', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.pool,
        remoteActionLabel: `Clear errors on ZFS pool ${input.pool}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
