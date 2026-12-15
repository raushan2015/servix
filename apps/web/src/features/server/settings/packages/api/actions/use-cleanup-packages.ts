// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidatePackages } from '../invalidate';

/** Clear the download cache, old leftovers or unused dependencies (background task). */
export function useCleanupPackages() {
  return useScopedMutation<{ what: 'cache' | 'old' | 'unused' }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/packages/cleanup', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `packages:${input.what}`,
        remoteActionLabel: `Clean up packages (${input.what})`,
      }),
    (qc, serverId) => invalidatePackages(qc, serverId),
  );
}
