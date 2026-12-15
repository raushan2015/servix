// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectScope } from '@servix/types';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from './query-keys';
import { serverAwareApi, type ServerAwareRequestInit } from './server-aware-api';

/**
 * Invalidates either the scoped remote query tree (`['remote', serverId]`) or
 * the listed local query keys without cross-server leakage.
 */
export function invalidateServerQueries(
  qc: QueryClient,
  serverId = 'local',
  localKeys: readonly (readonly unknown[])[] = [['server'], ['activity']],
) {
  if (serverId !== 'local') {
    return qc.invalidateQueries({ queryKey: ['remote', serverId] });
  }
  return Promise.all(localKeys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/**
 * React hook returning server-aware query keys, capability-scoped API caller,
 * and effective permission checks bound to the active tab server.
 */
export function useServerApi() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const qc = useQueryClient();

  const call = useCallback(
    <T,>(path: string, init?: ServerAwareRequestInit) =>
      serverAwareApi<T>(activeId, path, init),
    [activeId],
  );

  const key = useCallback(
    <T extends readonly unknown[]>(base: T) => qk.scoped(activeId, base),
    [activeId],
  );

  const invalidate = useCallback(
    (localKeys: readonly (readonly unknown[])[] = [['server'], ['activity']]) =>
      invalidateServerQueries(qc, activeId, localKeys),
    [activeId, qc],
  );

  const can = useCallback(
    (scope: ConnectScope) =>
      !isRemote || (activeServer.supportsRemoteAdmin && hasScope(scope)),
    [isRemote, activeServer.supportsRemoteAdmin, hasScope],
  );

  return { activeId, isRemote, activeServer, hasScope, can, api: call, key, invalidate };
}
