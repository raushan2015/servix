// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PruneKind, PruneResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Delete what nothing uses (stopped containers, unused images, volumes, networks, build cache). */
export function usePrune() {
  return useScopedMutation<{ kind: PruneKind }, PruneResult>(
    (serverId, input) =>
      serverAwareApi<PruneResult>(serverId, '/server/docker/prune', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.kind,
        remoteActionLabel: `Prune unused Docker ${input.kind}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
