import type { HistoryWindow, HostActivityItem, HostHistory, HostOverview } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** The agent samples every 5 s; the dashboard follows at the same pace. */
export const useServerOverview = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).serverOverview,
    queryFn: () => serverApi<HostOverview>(serverId, '/server/overview'),
    refetchInterval: 5_000,
    retry: 1,
    enabled: Boolean(serverId),
  });

export const useServerHistory = (serverId: string, window: HistoryWindow) =>
  useQuery({
    queryKey: qk(serverId).serverHistory(window),
    queryFn: () => serverApi<HostHistory>(serverId, `/server/history?window=${window}`),
    refetchInterval: window === '1h' ? 5_000 : 60_000,
    placeholderData: keepPreviousData,
    enabled: Boolean(serverId),
  });

export const useServerActivity = (serverId: string, limit = 15) =>
  useQuery({
    queryKey: qk(serverId).serverActivity(limit),
    queryFn: () => serverApi<HostActivityItem[]>(serverId, `/server/activity?limit=${limit}`),
    refetchInterval: 30_000,
    enabled: Boolean(serverId),
  });
