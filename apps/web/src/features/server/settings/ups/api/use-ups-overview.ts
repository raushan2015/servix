// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import type { UpsOverviewData } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useUpsOverview = (deviceId?: string, timeRange = '24h') => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key([...qk.ups.overview, deviceId ?? '', timeRange]),
    queryFn: () =>
      api<UpsOverviewData>(
        `/server/ups?timeRange=${encodeURIComponent(timeRange)}${deviceId ? `&deviceId=${encodeURIComponent(deviceId)}` : ''}`,
      ),
    refetchInterval: 5_000,
    enabled: !!activeId,
  });
};
