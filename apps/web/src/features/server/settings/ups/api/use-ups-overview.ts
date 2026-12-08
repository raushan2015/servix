'use client';
import type { UpsOverviewData } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
export const useUpsOverview = (deviceId?: string, timeRange = '24h') =>
  useQuery({
    queryKey: [...qk.ups.overview, deviceId ?? '', timeRange],
    queryFn: () =>
      api<UpsOverviewData>(
        `/server/ups?timeRange=${encodeURIComponent(timeRange)}${deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : ''}`,
      ),
    refetchInterval: 5_000,
  });
