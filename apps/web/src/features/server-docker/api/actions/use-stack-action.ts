// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Start / stop / restart all containers of a stack. */
export function useStackAction() {
  return useScopedMutation<{ name: string; action: 'start' | 'stop' | 'restart' }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/stacks/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.action} Compose stack ${input.name}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
