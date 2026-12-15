// Author: RAUSHAN KUMAR CHAUDHARY
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateHostServices } from '../invalidate';

export interface ServiceActionInput {
  name: string;
  action: 'start' | 'stop' | 'restart' | 'reload';
}

export function useServiceAction(serverId: string) {
  return useMobileScopedMutation<ServiceActionInput, { ok: true }>(
    serverId,
    (ctx, input) =>
      peerAwareServerApi<{ ok: true }>(ctx.serverId, ctx.peerId, '/server/services/action', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.action} service ${input.name}`,
      }),
    (qc, ctx) => invalidateHostServices(qc, ctx.scopeId),
  );
}
