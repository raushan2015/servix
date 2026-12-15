// Author: RAUSHAN KUMAR CHAUDHARY
import type { HistoryWindow, HostActivityItem, HostHistory, HostOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const peerId = ctx?.serverId === serverId ? ctx.activePeerId : null;
  return { peerId, scopeId: scopedServerId(serverId, peerId) };
}

/** The agent samples every 5 s; the dashboard follows at the same pace. */
export const useServerOverview = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).serverOverview,
    queryFn: () =>
      peerAwareServerApi<HostOverview>(serverId, peerId, '/server/overview', {
        capability: 'server.overview',
      }),
    refetchInterval: peerId ? 15_000 : 5_000,
    retry: 1,
    enabled: Boolean(serverId),
  });
};

export const useServerHistory = (serverId: string, window: HistoryWindow) => {
  const { peerId, scopeId } = usePeerScope(serverId);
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
    enabled: Boolean(serverId),
  });
};

export const useServerActivity = (serverId: string, limit = 15) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).serverActivity(limit),
    queryFn: () =>
      peerAwareServerApi<HostActivityItem[]>(serverId, peerId, `/server/activity?limit=${limit}`, {
        capability: 'server.activity',
        limit,
      }),
    refetchInterval: 30_000,
    enabled: Boolean(serverId),
  });
};
