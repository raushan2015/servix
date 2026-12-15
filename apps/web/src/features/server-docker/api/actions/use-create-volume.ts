// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Create a named volume. */
export function useCreateVolume() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, name) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/volumes', {
        method: 'POST',
        body: JSON.stringify({ name }),
        targetResource: name,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
