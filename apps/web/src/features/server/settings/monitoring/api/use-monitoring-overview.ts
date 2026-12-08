'use client';

import type { MonitoringOverviewData } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useMonitoringOverview = () =>
  useQuery({
    queryKey: qk.monitoring.overview,
    queryFn: () => api<MonitoringOverviewData>('/server/monitoring'),
    refetchInterval: 10_000,
  });
