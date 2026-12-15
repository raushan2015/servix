// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SystemUpdates } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Refresh the package index and count updates. */
export function useCheckUpdates() {
  return useScopedMutation<void, SystemUpdates>(
    (serverId) =>
      serverAwareApi<SystemUpdates>(serverId, '/server/updates/check', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'packages',
        remoteActionLabel: 'Check for package updates',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
