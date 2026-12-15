// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Update a container to the newest image of its tag. Returns the task that pulls, makes it again and deletes the old image. */
export function useUpdateContainerImage() {
  return useScopedMutation<{ id: string; name: string }, HostTask>(
    (serverId, c) =>
      serverAwareApi<HostTask>(serverId, '/server/docker/containers/update-image', {
        method: 'POST',
        body: JSON.stringify({ id: c.id, label: c.name }),
        requiresStepUp: true,
        targetResource: c.name || c.id,
      }),
    () => undefined,
  );
}
