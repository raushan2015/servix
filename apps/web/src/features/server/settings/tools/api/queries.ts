// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServerToolsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

export const TOOLS_KEY = ['server', 'settings', 'tools'] as const;

export const useServerTools = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(TOOLS_KEY),
    queryFn: () => api<ServerToolsOverview>('/server/settings/tools'),
    refetchInterval: 30_000,
    enabled: !!activeId,
  });
};
