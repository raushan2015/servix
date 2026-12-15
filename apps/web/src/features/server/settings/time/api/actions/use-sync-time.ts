// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Synchronize the clock now. */
export function useSyncTime() {
  return useScopedMutation<void, { ok: true }>(
    (serverId) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/time/sync', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'clock',
        remoteActionLabel: 'Synchronize system clock',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
