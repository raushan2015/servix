// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostServiceDetail, ServicesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

const q = encodeURIComponent;

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const isThisServer = ctx?.serverId === serverId;
  const peerId = isThisServer ? ctx.activePeerId : null;
  const canRead = !peerId || (isThisServer && ctx.hasScope('services:read'));
  const canAdminRead =
    !peerId || (isThisServer && Boolean(ctx.activePeer?.supportsRemoteAdmin) && ctx.hasScope('services:read'));
  return { peerId, scopeId: scopedServerId(serverId, peerId), canRead, canAdminRead };
}

export const useHostServices = (serverId: string) => {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).hostServices.overview,
    queryFn: () =>
      peerAwareServerApi<ServicesOverview>(serverId, peerId, '/server/services', {
        capability: 'server.services.overview',
      }),
    enabled: Boolean(serverId) && canRead,
    refetchInterval: peerId ? 25_000 : 15_000,
  });
};

export const useHostServiceDetail = (serverId: string, name: string | null) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).hostServices.detail(name ?? ''),
    queryFn: () =>
      peerAwareServerApi<HostServiceDetail>(serverId, peerId, `/server/services/detail?name=${q(name ?? '')}`),
    enabled: Boolean(serverId && name) && canAdminRead,
    refetchInterval: 15_000,
  });
};

export const useHostServiceLogs = (serverId: string, name: string | null, lines = 150) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).hostServices.logs(name ?? '', lines),
    queryFn: () =>
      peerAwareServerApi<{ lines: string[]; source: string }>(
        serverId,
        peerId,
        `/server/services/logs?name=${q(name ?? '')}&lines=${lines}`,
      ),
    enabled: Boolean(serverId && name) && canAdminRead,
    refetchInterval: 10_000,
  });
};
