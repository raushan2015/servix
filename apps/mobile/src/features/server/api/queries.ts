// Author: RAUSHAN KUMAR CHAUDHARY
import type { HistoryWindow, HostActivityItem, HostHistory, HostOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const peerId = ctx?.serverId === serverId ? ctx.activePeerId : null;
  // Stack navigation keeps previous screens mounted behind the current one.
  const focused = useIsFocused();
  return { peerId, scopeId: scopedServerId(serverId, peerId), enabled: focused && Boolean(serverId) };
}

/** Keep charts live. Settings pages only display system details such as the OS and uptime. */
export const useServerOverview = (serverId: string, mode: 'live' | 'summary' = 'live') => {
  const { peerId, scopeId, enabled } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).serverOverview,
    queryFn: () =>
      peerAwareServerApi<HostOverview>(serverId, peerId, '/server/overview', {
        capability: 'server.overview',
      }),
    refetchInterval: mode === 'summary' ? 60_000 : peerId ? 15_000 : 5_000,
    retry: 1,
    enabled,
  });
};

export const useServerHistory = (serverId: string, window: HistoryWindow) => {
  const { peerId, scopeId, enabled } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).serverHistory(window),
    queryFn: () =>
      peerAwareServerApi<HostHistory>(serverId, peerId, `/server/history?window=${window}`, {
        capability: 'server.history',
        window,
      }),
    refetchInterval: peerId ? 30_000 : window === '1h' ? 5_000 : 60_000,
    // Preserve previous chart data only when the time window changes on the same server scope.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey?.[0] === scopeId ? prev : undefined),
    enabled,
  });
};

export const useServerActivity = (serverId: string, limit = 15) => {
  const { peerId, scopeId, enabled } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).serverActivity(limit),
    queryFn: () =>
      peerAwareServerApi<HostActivityItem[]>(serverId, peerId, `/server/activity?limit=${limit}`, {
        capability: 'server.activity',
        limit,
      }),
    refetchInterval: 30_000,
    enabled,
  });
};
