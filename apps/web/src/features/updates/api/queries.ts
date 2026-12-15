// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpdateInstall, UpdateStatus } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** The version running and the newest one on techshan.app, as the server last asked. Looked at again every hour. */
export const useUpdate = () => useQuery({ queryKey: qk.update, queryFn: () => api<UpdateStatus>('/updates'), staleTime: 10 * 60_000, refetchInterval: 60 * 60_000 });

/**
 * How far the update started from the panel got. Asked every second and a half while it runs — the panel
 * restarts itself on the way, so an unanswered question is expected: what was known stays, and it is asked again.
 */
export const useUpdateInstall = (enabled: boolean) =>
  useQuery({
    queryKey: qk.updateInstall,
    queryFn: () => api<UpdateInstall>('/updates/install'),
    enabled,
    retry: false,
    refetchInterval: (q) => (q.state.data?.state === 'running' ? 1500 : false),
  });
