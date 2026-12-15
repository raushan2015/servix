// Author: RAUSHAN KUMAR CHAUDHARY
import type { removeContainerSchema } from '@servix/validation';
import type { z } from 'zod';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Remove a container (asks for your password once per 3 hours via step-up). */
export function useRemoveContainer(serverId: string) {
  return useMobileScopedMutation<z.input<typeof removeContainerSchema>, { ok: true }>(
    serverId,
    (ctx, input) =>
      peerAwareServerApi<{ ok: true }>(ctx.serverId, ctx.peerId, '/server/docker/containers/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name || input.id,
        remoteActionLabel: `Remove container ${input.name || input.id}`,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}
