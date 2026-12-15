// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Unmount a network drive (it stays saved). */
export function useUnmountNetworkDrive() {
  return useScopedMutation<{ mountPoint: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/network-drives/unmount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.mountPoint,
        remoteActionLabel: `Unmount ${input.mountPoint}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
