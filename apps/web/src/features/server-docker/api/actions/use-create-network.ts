// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Create a network. */
export function useCreateNetwork() {
  return useScopedMutation<{ name: string; driver: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/networks', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
