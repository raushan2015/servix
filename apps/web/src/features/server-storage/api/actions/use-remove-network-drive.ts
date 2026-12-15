// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Unmount a network drive and forget it, its password included. */
export function useRemoveNetworkDrive() {
  return useScopedMutation<{ mountPoint: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/network-drives/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.mountPoint,
        remoteActionLabel: `Remove network drive ${input.mountPoint}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
