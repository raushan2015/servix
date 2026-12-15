// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Forget the saved sign-in of a registry. */
export function useRegistryLogout() {
  return useScopedMutation<{ host: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/registries/logout', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.host,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
