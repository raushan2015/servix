// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Remove a volume and its data. */
export function useRemoveVolume() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, name) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/volumes/remove', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
        remoteActionLabel: `Remove Docker volume ${name}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
