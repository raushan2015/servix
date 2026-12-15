// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ConnectEventView,
  ConnectIdentityView,
  ConnectPeerView,
  ConnectPermissionRequestView,
  ConnectRequestView,
  MemberRow,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';

export function connectQk(serverId: string) {
  return {
    all: [serverId, 'connect'] as const,
    identity: [serverId, 'connect', 'identity'] as const,
    peers: [serverId, 'connect', 'peers'] as const,
    requests: [serverId, 'connect', 'requests'] as const,
    permissionRequests: [serverId, 'connect', 'permission-requests'] as const,
    events: (limit: number) => [serverId, 'connect', 'events', limit] as const,
    members: [serverId, 'connect', 'members'] as const,
  };
}

export const useConnectIdentity = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: connectQk(serverId).identity,
    queryFn: () => serverApi<ConnectIdentityView>(serverId, '/connect/identity'),
    enabled: Boolean(serverId) && enabled,
    staleTime: 30_000,
  });

export const useConnectPeers = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: connectQk(serverId).peers,
    queryFn: () => serverApi<ConnectPeerView[]>(serverId, '/connect/peers'),
    enabled: Boolean(serverId) && enabled,
    refetchInterval: 15_000,
  });

export const useConnectRequests = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: connectQk(serverId).requests,
    queryFn: () => serverApi<ConnectRequestView[]>(serverId, '/connect/requests'),
    enabled: Boolean(serverId) && enabled,
    refetchInterval: 10_000,
  });

export const useConnectPermissionRequests = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: connectQk(serverId).permissionRequests,
    queryFn: () => serverApi<ConnectPermissionRequestView[]>(serverId, '/connect/permission-requests'),
    enabled: Boolean(serverId) && enabled,
    refetchInterval: 10_000,
  });

export const useConnectEvents = (serverId: string, limit = 50, enabled = true) =>
  useQuery({
    queryKey: connectQk(serverId).events(limit),
    queryFn: () => serverApi<ConnectEventView[]>(serverId, `/connect/events?limit=${limit}`),
    enabled: Boolean(serverId) && enabled,
    refetchInterval: 20_000,
  });

export const useConnectWorkspaceMembers = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: connectQk(serverId).members,
    queryFn: () => serverApi<MemberRow[]>(serverId, '/settings/members'),
    enabled: Boolean(serverId) && enabled,
    staleTime: 30_000,
  });
