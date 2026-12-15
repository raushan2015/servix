// Author: RAUSHAN KUMAR CHAUDHARY
import type { DockerUpdates } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';

/** Ask the registries now whether newer images are out for the containers. */
export function useCheckImageUpdates(serverId: string) {
  return useMobileScopedMutation<void, DockerUpdates>(
    serverId,
    (ctx) =>
      peerAwareServerApi<DockerUpdates>(ctx.serverId, ctx.peerId, '/server/docker/updates/check', {
        method: 'POST',
        body: '{}',
      }),
    async (qc, ctx, data) => {
      qc.setQueryData(qk(ctx.scopeId).docker.updates, data);
      await qc.invalidateQueries({ queryKey: qk(ctx.scopeId).docker.containers });
    },
  );
}
