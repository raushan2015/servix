// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

export const useDnsOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(['server', 'dns', 'overview']),
    queryFn: () => api<DnsOverview>('/server/dns'),
    refetchInterval: 10_000,
    enabled: !!activeId,
  });
};
