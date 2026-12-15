// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Start the NFS server (and keep it on after a restart), or stop it. */
export function useSetNfsServer() {
  return useScopedMutation<{ on: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/storage/nfs-exports/server', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'nfs-server',
        remoteActionLabel: `${input.on ? 'Start' : 'Stop'} NFS server`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
