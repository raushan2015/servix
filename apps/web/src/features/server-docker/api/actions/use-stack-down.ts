// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Take down a stack deployed from Servix (removes its containers). */
export function useStackDown() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, name) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/stacks/down', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
