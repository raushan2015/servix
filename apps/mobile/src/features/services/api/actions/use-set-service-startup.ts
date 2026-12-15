// Author: RAUSHAN KUMAR CHAUDHARY
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateHostServices } from '../invalidate';

export interface ServiceStartupInput {
  name: string;
  action: 'enable' | 'disable' | 'mask' | 'unmask';
}

export function useSetServiceStartup(serverId: string) {
  return useMobileScopedMutation<ServiceStartupInput, { ok: true }>(
    serverId,
    (ctx, input) =>
      peerAwareServerApi<{ ok: true }>(ctx.serverId, ctx.peerId, '/server/services/startup', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
      }),
    (qc, ctx) => invalidateHostServices(qc, ctx.scopeId),
  );
}
