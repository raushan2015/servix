// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Upgrade the named packages, or everything when the list is empty (background task). */
export function useUpgradePackages() {
  return useScopedMutation<{ names: string[] }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/packages/upgrade', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.names.length ? input.names.join(', ') : 'all-packages',
        remoteActionLabel: input.names.length ? `Upgrade packages: ${input.names.join(', ')}` : 'Upgrade all packages',
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
