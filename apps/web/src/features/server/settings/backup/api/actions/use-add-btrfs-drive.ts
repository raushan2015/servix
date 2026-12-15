// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBtrfs } from '../invalidate';

/** Add a free drive to a mounted volume (it is erased). */
export function useAddBtrfsDrive() {
  return useScopedMutation<{ uuid: string; name: string; device: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/backup/btrfs/device/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.name} (${input.device})`,
        remoteActionLabel: `Add drive ${input.device} to Btrfs volume ${input.name}`,
      }),
    (qc, serverId) => invalidateBtrfs(qc, serverId),
  );
}
