'use client';

import type { LogQueryResult, LogSource, LogStats } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk, qs } from '@/lib/query-keys';

const K = qk.logs;

export interface LogQuery {
  source?: string;
  level?: string;
  q?: string;
  since?: number;
  until?: number;
  limit: number;
}

export const useLogSources = () => useQuery({ queryKey: K.sources, queryFn: () => api<LogSource[]>('/server/logs/sources'), refetchInterval: 60_000 });
export const useLogStats = () => useQuery({ queryKey: K.stats, queryFn: () => api<LogStats>('/server/logs/stats'), refetchInterval: 60_000 });
export const useLogEntries = (q: LogQuery, live: boolean) =>
  useQuery({ queryKey: K.entries({ ...q }), queryFn: () => api<LogQueryResult>(`/server/logs/entries${qs({ ...q })}`), enabled: !!q.source, refetchInterval: live ? 5_000 : false, placeholderData: keepPreviousData });
