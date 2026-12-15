// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { containerActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Start / stop / restart / pause / unpause / kill. */
export function useContainerAction() {
  return useScopedMutation<z.infer<typeof containerActionSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/docker/containers/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name || input.id,
        remoteActionLabel: `${input.action} container ${input.name || input.id}`,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
