// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Make a logical volume larger; its file system grows with it. */
export function useExtendLvmVolume() {
  return useScopedMutation<{ group: string; volume: string; addBytes?: number | null }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/lvm/volume/extend', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.group}/${input.volume}`,
        remoteActionLabel: `Extend LVM volume ${input.group}/${input.volume}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
