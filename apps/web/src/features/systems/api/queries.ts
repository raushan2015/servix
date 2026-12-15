// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServiceDetail, ServiceItem, SystemEventItem, SystemResources, SystemsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

export const useSystemsOverview = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.systemsOverview),
    queryFn: () => serverAwareApi<SystemsOverview>(activeId, '/systems/overview', { capability: 'systems.overview' }),
    refetchInterval: LIVE,
  });
};

export const useServices = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.services),
    queryFn: () => serverAwareApi<ServiceItem[]>(activeId, '/systems/services', { capability: 'systems.services' }),
    refetchInterval: LIVE,
  });
};

export const useService = (key: string | undefined) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: qk.service(key ?? ''),
    queryFn: () => api<ServiceDetail>(`/systems/services/${key}`),
    enabled: !isRemote && !!key,
    refetchInterval: LIVE,
  });
};

/** Host gauges refresh faster than the rest (the API samples every 5 s). */
export const useResources = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.resources),
    queryFn: () => serverAwareApi<SystemResources>(activeId, '/systems/resources', { capability: 'systems.resources', window: 'now' }),
    refetchInterval: 10_000,
  });
};

export const useSystemEvents = (limit: number) => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.systemEvents(limit)),
    queryFn: () =>
      serverAwareApi<SystemEventItem[]>(activeId, `/systems/events?limit=${limit}`, {
        capability: 'systems.events',
        limit,
      }),
    refetchInterval: LIVE,
  });
};
