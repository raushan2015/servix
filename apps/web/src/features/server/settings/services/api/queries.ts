'use client';

import type { HostServiceDetail, ServicesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const q = encodeURIComponent;

export const useServices = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.hostServices.overview),
    queryFn: () => serverAwareApi<ServicesOverview>(activeId, '/server/services', { capability: 'server.services.overview' }),
    refetchInterval: 15_000,
  });
};

export const useServiceDetail = (name: string | null) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: qk.hostServices.detail(name ?? ''),
    queryFn: () => api<HostServiceDetail>(`/server/services/detail?name=${q(name!)}`),
    enabled: !isRemote && !!name,
    refetchInterval: 15_000,
  });
};

export const useServiceLogs = (name: string | null, lines = 200) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: qk.hostServices.logs(name ?? '', lines),
    queryFn: () => api<{ lines: string[]; source: string }>(`/server/services/logs?name=${q(name!)}&lines=${lines}`),
    enabled: !isRemote && !!name,
    refetchInterval: 10_000,
  });
};

export const useServiceOverride = (name: string | null, enabled = true) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: qk.hostServices.override(name ?? ''),
    queryFn: () => api<{ path: string; text: string }>(`/server/services/override?name=${q(name!)}`),
    enabled: !isRemote && !!name && enabled,
  });
};
