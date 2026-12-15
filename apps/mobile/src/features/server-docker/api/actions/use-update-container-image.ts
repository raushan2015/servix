// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask } from '@servix/types';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Update a container to the newest image of its tag (step-up required). */
export function useUpdateContainerImage(serverId: string) {
  return useMobileScopedMutation<{ id: string; name: string }, HostTask>(
    serverId,
    (ctx, container) =>
      peerAwareServerApi<HostTask>(ctx.serverId, ctx.peerId, '/server/docker/containers/update-image', {
        method: 'POST',
        body: JSON.stringify({ id: container.id, label: container.name }),
        requiresStepUp: true,
        targetResource: container.name || container.id,
      }),
    (qc, ctx) => invalidateDocker(qc, ctx.scopeId),
  );
}
