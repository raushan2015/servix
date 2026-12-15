// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Rename a container, change its restart policy and its memory / CPU limits (0 lifts a limit). */
export function useUpdateContainer() {
  return useScopedMutation<
    { id: string; label?: string; name?: string; restart?: string; memoryMb?: number; cpus?: number },
    { ok: true }
  >(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/containers/update', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.label || input.name || input.id,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
