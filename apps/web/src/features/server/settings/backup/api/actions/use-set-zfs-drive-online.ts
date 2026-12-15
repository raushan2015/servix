// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateZfs } from '../invalidate';

/** Switch a drive of a pool off (before pulling it out) or on again. */
export function useSetZfsDriveOnline() {
  return useScopedMutation<{ pool: string; device: string; online: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/zfs/device/online', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.pool} (${input.device})`,
        remoteActionLabel: `Set ZFS drive ${input.device} ${input.online ? 'online' : 'offline'}`,
      }),
    (qc, serverId) => invalidateZfs(qc, serverId),
  );
}
