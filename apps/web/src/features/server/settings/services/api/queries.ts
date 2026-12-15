// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostServiceDetail, ServicesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const q = encodeURIComponent;

function useRemoteServicesReady() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canRead = !isRemote || hasScope('services:read');
  const canAdminProtocol = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('services:read'));
  const canManageProtocol = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('services:manage'));
  return { activeId, canRead, canAdminProtocol, canManageProtocol };
}

export const useServices = () => {
  const { activeId, canRead } = useRemoteServicesReady();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.hostServices.overview),
    queryFn: () =>
      serverAwareApi<ServicesOverview>(activeId, '/server/services', { capability: 'server.services.overview' }),
    enabled: canRead,
    refetchInterval: 15_000,
  });
};

export const useServiceDetail = (name: string | null) => {
  const { activeId, canAdminProtocol } = useRemoteServicesReady();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.hostServices.detail(name ?? '')),
    queryFn: () => serverAwareApi<HostServiceDetail>(activeId, `/server/services/detail?name=${q(name!)}`),
    enabled: canAdminProtocol && !!name,
    refetchInterval: 15_000,
  });
};

export const useServiceLogs = (name: string | null, lines = 200) => {
  const { activeId, canAdminProtocol } = useRemoteServicesReady();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.hostServices.logs(name ?? '', lines)),
    queryFn: () =>
      serverAwareApi<{ lines: string[]; source: string }>(
        activeId,
        `/server/services/logs?name=${q(name!)}&lines=${lines}`,
      ),
    enabled: canAdminProtocol && !!name,
    refetchInterval: 10_000,
  });
};

export const useServiceOverride = (name: string | null, enabled = true) => {
  const { activeId, canManageProtocol } = useRemoteServicesReady();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.hostServices.override(name ?? '')),
    queryFn: () =>
      serverAwareApi<{ path: string; text: string }>(activeId, `/server/services/override?name=${q(name!)}`),
    enabled: canManageProtocol && !!name && enabled,
  });
};
