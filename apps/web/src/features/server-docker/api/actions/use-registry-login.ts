// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Sign the server in to an image registry. */
export function useRegistryLogin() {
  return useScopedMutation<{ host: string; username: string; password: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/registries/login', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.host,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
