// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Restart Docker on the server. Where this panel itself runs in Docker it goes away for a moment and comes back. */
export function useRestartEngine() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/docker/engine/restart', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'docker-engine',
      }),
    () => undefined,
  );
}
