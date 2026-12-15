// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RecreateContainerInput } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Make a container again with a changed image, ports, volumes, devices…; answers the new container's id. */
export function useRecreateContainer() {
  return useScopedMutation<RecreateContainerInput, { id: string }>(
    (serverId, input) =>
      serverAwareApi<{ id: string }>(serverId, '/server/docker/containers/recreate', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name || input.id,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
