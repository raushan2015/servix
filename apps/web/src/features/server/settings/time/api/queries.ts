// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TimeSettings } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useTimeSettings = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.time.settings), queryFn: () => api<TimeSettings>('/server/time'), refetchInterval: 30_000, enabled: !!activeId });
};

export const useTimeZones = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.time.zones), queryFn: () => api<string[]>('/server/time/zones'), staleTime: 3_600_000, enabled: !!activeId });
};
