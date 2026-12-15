// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateLvm } from '../invalidate';

/** Install the LVM tools (background task). */
export function useInstallLvm() {
  return useScopedMutation<Record<string, never>, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/backup/lvm/install', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'lvm2',
        remoteActionLabel: 'Install LVM tools',
      }),
    (qc, serverId) => invalidateLvm(qc, serverId),
  );
}
