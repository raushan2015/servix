// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AccountsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useAccounts = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.accounts),
    queryFn: () => api<AccountsOverview>('/server/accounts'),
    refetchInterval: 30_000,
    enabled: !!activeId,
  });
};
