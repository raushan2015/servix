// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Add a package repository to the host's package manager. */
export function useAddRepo() {
  return useScopedMutation<{ url: string; name?: string; type?: string; suites?: string[]; components?: string[]; key?: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/packages/repos/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name ?? input.url,
        remoteActionLabel: `Add package repository ${input.name ?? input.url}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
