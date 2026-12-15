// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Add an Ubuntu PPA with add-apt-repository (background task). */
export function useAddPpa() {
  return useScopedMutation<{ ppa: string }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/packages/repos/ppa', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.ppa,
        remoteActionLabel: `Add PPA ${input.ppa}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
