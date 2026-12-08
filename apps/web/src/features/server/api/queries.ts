'use client';

import type { HistoryWindow, HostActivityItem, HostHistory, HostOverview, ServerSummary } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** The agent samples every 5 s; the dashboard follows at the same pace. */
export const useServerOverview = () => useQuery({ queryKey: qk.serverOverview, queryFn: () => api<HostOverview>('/server/overview'), refetchInterval: 5_000, retry: 1 });

export const useServerHistory = (window: HistoryWindow) =>
  useQuery({ queryKey: qk.serverHistory(window), queryFn: () => api<HostHistory>(`/server/history?window=${window}`), refetchInterval: window === '1h' ? 5_000 : 60_000, placeholderData: keepPreviousData });

export const useServerActivity = (limit: number) => useQuery({ queryKey: qk.serverActivity(limit), queryFn: () => api<HostActivityItem[]>(`/server/activity?limit=${limit}`), refetchInterval: 30_000 });

export const useServers = () => useQuery({ queryKey: qk.servers, queryFn: () => api<ServerSummary[]>('/server/servers'), refetchInterval: 30_000 });
