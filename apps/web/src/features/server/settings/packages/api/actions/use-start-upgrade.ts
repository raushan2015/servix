// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Upgrade every package (background task). */
export function useStartUpgrade() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/updates/upgrade', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'packages',
        remoteActionLabel: 'Upgrade all packages',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
