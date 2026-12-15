// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Stop trusting one repository signing key. */
export function useDeleteRepoKey() {
  return useScopedMutation<{ id: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/packages/keys/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Delete repository key ${input.id}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
