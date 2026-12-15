// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Switch a swap area off for good; a swap file is deleted (background task). */
export function useRemoveSwap() {
  return useScopedMutation<{ path: string }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/storage/swap/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Remove swap ${input.path}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
