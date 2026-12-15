// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Change one repository's URL, suites, components or key. */
export function useUpdateRepo() {
  return useScopedMutation<{ url: string; name?: string; type?: string; suites?: string[]; components?: string[]; key?: string } & { id: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/packages/repos/update', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name ?? input.id,
        remoteActionLabel: `Update repository ${input.name ?? input.id}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
