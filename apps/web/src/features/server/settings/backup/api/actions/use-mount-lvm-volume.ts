// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Mount a logical volume (and at every start of the server). */
export function useMountLvmVolume() {
  return useScopedMutation<{ group: string; volume: string }, { mountPoint: string }>(
    (serverId, input) =>
      serverAwareApi<{ mountPoint: string }>(serverId, '/server/backup/lvm/volume/mount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.group}/${input.volume}`,
        remoteActionLabel: `Mount LVM volume ${input.group}/${input.volume}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
