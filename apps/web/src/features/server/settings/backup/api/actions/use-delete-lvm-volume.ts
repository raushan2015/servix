// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Delete an unmounted logical volume or snapshot. */
export function useDeleteLvmVolume() {
  return useScopedMutation<{ group: string; volume: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/lvm/volume/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.group}/${input.volume}`,
        remoteActionLabel: `Delete LVM volume ${input.group}/${input.volume}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
