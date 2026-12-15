// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AdvancedOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

export const ADVANCED_KEY = ['server', 'settings', 'advanced'] as const;

export const useAdvancedOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(ADVANCED_KEY), queryFn: () => api<AdvancedOverview>('/server/settings/advanced'), refetchInterval: 30_000, enabled: !!activeId });
};
