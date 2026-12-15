// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Mount a saved network drive that is not mounted now. */
export function useMountNetworkDrive() {
  return useScopedMutation<{ mountPoint: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/network-drives/mount', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.mountPoint,
        remoteActionLabel: `Mount ${input.mountPoint}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
