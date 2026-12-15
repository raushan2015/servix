// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Install the NFS server (background task). */
export function useInstallNfsServer() {
  return useScopedMutation<Record<string, never>, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/storage/nfs-exports/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'nfs-server',
        remoteActionLabel: 'Install NFS server',
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
