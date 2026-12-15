// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Unmount a logical volume. */
export function useUnmountLvmVolume() {
  return useScopedMutation<{ group: string; volume: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/lvm/volume/unmount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.group}/${input.volume}`,
        remoteActionLabel: `Unmount LVM volume ${input.group}/${input.volume}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
