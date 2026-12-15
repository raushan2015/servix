// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ServiceDetail,
  ServiceItem,
  SystemEventItem,
  SystemResources,
  SystemsOverview,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { serverApi } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const peerId = ctx?.serverId === serverId ? ctx.activePeerId : null;
  return { peerId, scopeId: scopedServerId(serverId, peerId) };
}

export const useSystemsOverview = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).systems.overview,
    queryFn: () =>
      peerAwareServerApi<SystemsOverview>(serverId, peerId, '/systems/overview', {
        capability: 'systems.overview',
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 20_000 : LIVE,
  });
};

export const useSystemsServices = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).systems.services,
    queryFn: () =>
      peerAwareServerApi<ServiceItem[]>(serverId, peerId, '/systems/services', {
        capability: 'systems.services',
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 20_000 : LIVE,
  });
};

export const useSystemsService = (serverId: string, key: string | null) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).systems.service(key ?? ''),
    queryFn: () => serverApi<ServiceDetail>(serverId, `/systems/services/${key}`),
    enabled: Boolean(serverId && key) && !peerId,
    refetchInterval: LIVE,
  });
};

export const useSystemResources = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).systems.resources,
    queryFn: () =>
      peerAwareServerApi<SystemResources>(serverId, peerId, '/systems/resources', {
        capability: 'systems.resources',
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 20_000 : 10_000,
  });
};

export const useSystemEvents = (serverId: string, limit = 15) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).systems.events(limit),
    queryFn: () =>
      peerAwareServerApi<SystemEventItem[]>(serverId, peerId, `/systems/events?limit=${limit}`, {
        capability: 'systems.events',
        limit,
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 20_000 : LIVE,
  });
};
