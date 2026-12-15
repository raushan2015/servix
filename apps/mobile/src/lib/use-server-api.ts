// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectScope } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import {
  peerAwareServerApi,
  scopedServerId,
  type MobileServerAwareRequestInit,
} from './server-aware-api';

/**
 * Mobile companion to Web's `useServerApi`: binds every query key, capability
 * check, and peer-aware request to `(serverId, activePeerId)`.
 */
export function useMobileServerApi(serverId: string) {
  const qc = useQueryClient();
  const ctx = useOptionalCurrentServer();
  const isThis = ctx?.serverId === serverId;
  const peerId = isThis ? ctx.activePeerId : null;
  const activePeer = isThis ? ctx.activePeer : null;
  const scopeId = scopedServerId(serverId, peerId);

  const can = useCallback(
    (scope: ConnectScope) =>
      !peerId || (Boolean(activePeer?.supportsRemoteAdmin) && Boolean(ctx?.hasScope(scope))),
    [peerId, activePeer, ctx],
  );

  const api = useCallback(
    <T,>(path: string, init?: MobileServerAwareRequestInit) =>
      peerAwareServerApi<T>(serverId, peerId, path, init),
    [serverId, peerId],
  );

  const invalidate = useCallback(
    (queryKey: readonly unknown[]) => qc.invalidateQueries({ queryKey }),
    [qc],
  );

  return {
    serverId,
    peerId,
    scopeId,
    isRemotePeer: Boolean(peerId),
    activePeer,
    can,
    api,
    invalidate,
  };
}
