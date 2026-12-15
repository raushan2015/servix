// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { removeContainerSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Remove a container (asks for your password once per 3 hours). */
export function useRemoveContainer() {
  return useScopedMutation<z.input<typeof removeContainerSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/containers/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name || input.id,
        remoteActionLabel: `Remove container ${input.name || input.id}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
