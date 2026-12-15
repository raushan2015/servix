// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Remove an image. */
export function useRemoveImage() {
  return useScopedMutation<{ id: string; force?: boolean }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/images/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Remove Docker image ${input.id}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
