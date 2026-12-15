// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Save a stack's compose file and apply it. */
export function useUpdateStack() {
  return useScopedMutation<{ name: string; content: string }, { output: string }>(
    (serverId, input) =>
      serverAwareApi<{ output: string }>(serverId, '/server/docker/stacks/update', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
