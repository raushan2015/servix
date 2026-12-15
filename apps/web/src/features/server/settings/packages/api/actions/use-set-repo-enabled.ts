// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Switch one repository on or off. */
export function useSetRepoEnabled() {
  return useScopedMutation<{ id: string; enabled: boolean }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/packages/repos/enabled', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} repository ${input.id}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
