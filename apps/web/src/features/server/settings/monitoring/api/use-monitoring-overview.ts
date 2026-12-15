// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MonitoringOverviewData } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useMonitoringOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.monitoring.overview),
    queryFn: () => api<MonitoringOverviewData>('/server/monitoring'),
    refetchInterval: 10_000,
    enabled: !!activeId,
  });
};
