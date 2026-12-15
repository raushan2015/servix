// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Power the server off. Never retried automatically. */
export function useShutdownServer() {
  return useScopedMutation<void, { ok: true; inSeconds: number }>(
    (serverId) =>
      serverAwareApi<{ ok: true; inSeconds: number }>(serverId, '/server/system/shutdown', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'server',
        remoteActionLabel: 'Shut down server',
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
    { retry: false },
  );
}
