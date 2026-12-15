// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Create a logical volume, formatted and mounted when a file system is chosen. */
export function useCreateLvmVolume() {
  return useScopedMutation<{ group: string; name: string; sizeBytes?: number | null; fsType?: 'ext4' | 'xfs' | 'btrfs' | null }, { path: string; mountPoint: string | null }>(
    (serverId, input) =>
      serverAwareApi<{ path: string; mountPoint: string | null }>(serverId, '/server/backup/lvm/volume/create', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.group}/${input.name}`,
        remoteActionLabel: `Create LVM volume ${input.group}/${input.name}`,
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
