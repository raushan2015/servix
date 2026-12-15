// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Take one side of a mirror, or a spare, out of a pool. */
export function useRemoveZfsDrive() {
  return useScopedMutation<{ pool: string; device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/device/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.pool} (${input.device})`,
        remoteActionLabel: `Remove drive ${input.device} from ZFS pool ${input.pool}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
