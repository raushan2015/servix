// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogQueryResult, LogSource, LogStats } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { qk, qs } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

const K = qk.logs;

export interface LogQuery {
  source?: string;
  level?: string;
  q?: string;
  since?: number;
  until?: number;
  limit: number;
}

export const useLogSources = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.sources), queryFn: () => api<LogSource[]>('/server/logs/sources'), refetchInterval: 60_000, enabled: !!activeId });
};

export const useLogStats = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.stats), queryFn: () => api<LogStats>('/server/logs/stats'), refetchInterval: 60_000, enabled: !!activeId });
};

export const useLogEntries = (q: LogQuery, live: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.entries({ ...q })),
    queryFn: () => api<LogQueryResult>(`/server/logs/entries${qs({ ...q })}`),
    enabled: !!activeId && !!q.source,
    refetchInterval: live ? 5_000 : false,
    placeholderData: keepPreviousData,
  });
};
