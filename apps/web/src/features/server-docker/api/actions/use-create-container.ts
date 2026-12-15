// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CreateContainerInput } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Create + start a container (pulls the image when needed). */
export function useCreateContainer() {
  return useScopedMutation<CreateContainerInput, { id: string }>(
    (serverId, input) =>
      serverAwareApi<{ id: string }>(serverId, '/server/docker/containers', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
