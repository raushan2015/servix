// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask, NetworkDriveType } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Install the NFS or SMB client (background task). */
export function useInstallNetworkDriveTools() {
  return useScopedMutation<{ type: NetworkDriveType }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/storage/network-drives/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.type,
        remoteActionLabel: `Install ${input.type.toUpperCase()} client tools`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
