// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Install the OpenSSH server (background task). */
export function useInstallSsh() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/remote-access/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'openssh-server',
        remoteActionLabel: 'Install OpenSSH server',
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
