// Author: RAUSHAN KUMAR CHAUDHARY
import type { containerActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Start, stop, restart, pause, unpause or kill a container. */
export function useContainerAction(serverId: string) {
  return useMobileScopedMutation<z.infer<typeof containerActionSchema>, { ok: true }>(
    serverId,
    (ctx, input) =>
      peerAwareServerApi<{ ok: true }>(ctx.serverId, ctx.peerId, '/server/docker/containers/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name || input.id,
        remoteActionLabel: `${input.action} container ${input.name || input.id}`,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}
