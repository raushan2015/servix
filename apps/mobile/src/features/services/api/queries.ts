import type { HostServiceDetail, ServicesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

const q = encodeURIComponent;

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const peerId = ctx?.serverId === serverId ? ctx.activePeerId : null;
  return { peerId, scopeId: scopedServerId(serverId, peerId) };
}

export const useHostServices = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).hostServices.overview,
    queryFn: () =>
      peerAwareServerApi<ServicesOverview>(serverId, peerId, '/server/services', {
        capability: 'server.services.overview',
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 25_000 : 15_000,
  });
};

export const useHostServiceDetail = (serverId: string, name: string | null) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).hostServices.detail(name ?? ''),
    queryFn: () =>
      serverApi<HostServiceDetail>(serverId, `/server/services/detail?name=${q(name ?? '')}`),
    enabled: Boolean(serverId && name) && !peerId,
    refetchInterval: 15_000,
  });
};

export const useHostServiceLogs = (serverId: string, name: string | null, lines = 150) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).hostServices.logs(name ?? '', lines),
    queryFn: () =>
      serverApi<{ lines: string[]; source: string }>(
        serverId,
        `/server/services/logs?name=${q(name ?? '')}&lines=${lines}`,
      ),
    enabled: Boolean(serverId && name) && !peerId,
    refetchInterval: 10_000,
  });
};
