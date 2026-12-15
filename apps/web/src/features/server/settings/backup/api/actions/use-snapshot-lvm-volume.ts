// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Take a snapshot of a logical volume. */
export function useSnapshotLvmVolume() {
  return useScopedMutation<{ group: string; volume: string }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/backup/lvm/volume/snapshot', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.group}/${input.volume}`,
        remoteActionLabel: `Snapshot LVM volume ${input.group}/${input.volume}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
