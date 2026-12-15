// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DockerUpdates } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Ask the registries now whether newer images are out for the containers. */
export function useCheckImageUpdates() {
  return useScopedMutation<void, DockerUpdates>(
    (serverId) =>
      serverAwareApi<DockerUpdates>(serverId, '/server/docker/updates/check', {
        method: 'POST',
        body: '{}',
      }),
    async (qc, serverId, d) => {
      qc.setQueryData(qk.scoped(serverId, qk.docker.updates), d);
      await qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.docker.containers) });
    },
  );
}
