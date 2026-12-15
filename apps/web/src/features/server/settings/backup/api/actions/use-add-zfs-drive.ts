// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Add a free drive to a pool: as a mirror of a drive, in place of one, as a spare, or as more space. */
export function useAddZfsDrive() {
  return useScopedMutation<{ pool: string; device: string; as: 'mirror' | 'replace' | 'spare' | 'stripe'; target?: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/device/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.pool} (${input.device})`,
        remoteActionLabel: `Add drive ${input.device} to ZFS pool ${input.pool}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
