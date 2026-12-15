// Author: RAUSHAN KUMAR CHAUDHARY
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { scopedServerId } from './server-aware-api';

/**
 * Mobile companion to Web's `useScopedMutation`. Captures `(serverId, activePeerId)` at call time
 * so invalidations always hit the scoped server/peer key even if the user switches peers mid-flight.
 */
export function useMobileScopedMutation<TInput, TData = unknown>(
  serverId: string,
  run: (
    ctx: { serverId: string; peerId: string | null; scopeId: string },
    input: TInput,
  ) => Promise<TData>,
  invalidate: (
    qc: QueryClient,
    ctx: { serverId: string; peerId: string | null; scopeId: string },
    data: TData,
    input: TInput,
  ) => Promise<unknown> | unknown,
) {
  const qc = useQueryClient();
  const serverCtx = useOptionalCurrentServer();
  const peerId = serverCtx?.serverId === serverId ? serverCtx.activePeerId : null;
  const peerIdRef = useRef(peerId);
  peerIdRef.current = peerId;

  return useMutation({
    mutationFn: async (input: TInput) => {
      const targetPeerId = peerIdRef.current;
      const ctx = {
        serverId,
        peerId: targetPeerId,
        scopeId: scopedServerId(serverId, targetPeerId),
      };
      const data = await run(ctx, input);
      await invalidate(qc, ctx, data, input);
      return data;
    },
  });
}
