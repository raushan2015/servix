// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Remove a network. */
export function useRemoveNetwork() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, name) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/networks/remove', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
        remoteActionLabel: `Remove Docker network ${name}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
