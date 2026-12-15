// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HistoryWindow, HostActivityItem, HostHistory, HostOverview, ServerSummary } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

function isSameServerHistoryKey(queryKey: readonly unknown[] | undefined, activeId: string): boolean {
  if (!queryKey) return false;
  if (activeId === 'local') return queryKey[0] !== 'remote';
  return queryKey[0] === 'remote' && queryKey[1] === activeId;
}

/** Keep charts live. Settings pages only display system details such as the OS and uptime. */
export const useServerOverview = (mode: 'live' | 'summary' = 'live') => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.serverOverview),
    queryFn: () => serverAwareApi<HostOverview>(activeId, '/server/overview', { capability: 'server.overview' }),
    refetchInterval: mode === 'summary' ? 60_000 : 5_000,
    retry: 1,
  });
};

export const useServerHistory = (window: HistoryWindow) => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.serverHistory(window)),
    queryFn: () =>
      serverAwareApi<HostHistory>(activeId, `/server/history?window=${window}`, {
        capability: 'server.history',
        window,
      }),
    refetchInterval: window === '1h' ? 5_000 : 60_000,
    // Keep previous window data ONLY while viewing the same server; never retain history across server switches.
    placeholderData: (prev, prevQuery) => (isSameServerHistoryKey(prevQuery?.queryKey, activeId) ? prev : undefined),
  });
};

export const useServerActivity = (limit: number) => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.serverActivity(limit)),
    queryFn: () =>
      serverAwareApi<HostActivityItem[]>(activeId, `/server/activity?limit=${limit}`, {
        capability: 'server.activity',
        limit,
      }),
    refetchInterval: 30_000,
  });
};

export const useServers = () => useQuery({ queryKey: qk.servers, queryFn: () => api<ServerSummary[]>('/server/servers'), refetchInterval: 30_000 });
