// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Remove packages; `purge` also deletes their configuration (background task). */
export function useRemovePackages() {
  return useScopedMutation<{ names: string[]; purge?: boolean }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/packages/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.names.join(', '),
        remoteActionLabel: `${input.purge ? 'Purge' : 'Remove'} packages: ${input.names.join(', ')}`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
