// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RemoteAccessOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useRemoteAccess = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.remoteAccess.overview),
    queryFn: () => api<RemoteAccessOverview>('/server/remote-access'),
    refetchInterval: 15_000,
    enabled: !!activeId,
  });
};

export const useFail2banReport = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.remoteAccess.fail2banReport),
    queryFn: () => api<{ text: string }>('/server/remote-access/fail2ban/report'),
    enabled: !!activeId && on,
  });
};
