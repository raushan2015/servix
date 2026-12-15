// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Start (or stop) a scrub: every block is read and repaired from a second copy. */
export function useScrubZfsPool() {
  return useScopedMutation<{ pool: string; stop?: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/scrub', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.pool,
        remoteActionLabel: `${input.stop ? 'Stop' : 'Start'} scrub on ZFS pool ${input.pool}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
