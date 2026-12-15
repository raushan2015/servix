// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ContainerDetail,
  ContainerItem,
  DockerCreateOptions,
  DockerSummary,
  DockerUpdates,
  ImageItem,
  NetworkItem,
  StackItem,
  StackTemplate,
  VolumeItem,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const isThisServer = ctx?.serverId === serverId;
  const peerId = isThisServer ? ctx.activePeerId : null;
  const canRead = !peerId || (isThisServer && ctx.hasScope('docker:read'));
  const canAdminRead =
    !peerId || (isThisServer && Boolean(ctx.activePeer?.supportsRemoteAdmin) && ctx.hasScope('docker:read'));
  return { peerId, scopeId: scopedServerId(serverId, peerId), canRead, canAdminRead };
}

export const useDockerSummary = (serverId: string) => {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.summary,
    queryFn: () =>
      peerAwareServerApi<DockerSummary>(serverId, peerId, '/server/docker/summary', {
        capability: 'server.docker.summary',
      }),
    refetchInterval: 30_000,
    enabled: Boolean(serverId) && canRead,
  });
};

export const useContainers = (serverId: string) => {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.containers,
    queryFn: () =>
      peerAwareServerApi<ContainerItem[]>(serverId, peerId, '/server/docker/containers', {
        capability: 'server.docker.containers',
      }),
    refetchInterval: peerId ? 20_000 : 10_000,
    enabled: Boolean(serverId) && canRead,
  });
};

export const useDockerUpdates = (serverId: string) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.updates,
    queryFn: () => peerAwareServerApi<DockerUpdates>(serverId, peerId, '/server/docker/updates'),
    refetchInterval: (q) => (q.state.data?.checking ? 3_000 : 60_000),
    enabled: Boolean(serverId) && canAdminRead,
  });
};

export const useContainer = (serverId: string, id: string | undefined) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.container(id ?? ''),
    queryFn: () => peerAwareServerApi<ContainerDetail>(serverId, peerId, `/server/docker/containers/${id}`),
    enabled: Boolean(serverId) && Boolean(id) && canAdminRead,
    refetchInterval: 10_000,
  });
};

export const useContainerLogs = (serverId: string, id: string | undefined, tail = 200) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.logs(id ?? '', tail),
    queryFn: () =>
      peerAwareServerApi<{ logs: string }>(serverId, peerId, `/server/docker/containers/${id}/logs?tail=${tail}`),
    enabled: Boolean(serverId) && Boolean(id) && canAdminRead,
    refetchInterval: 5_000,
  });
};

export const useDockerImages = (serverId: string, enabled = true) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.images,
    queryFn: () => peerAwareServerApi<ImageItem[]>(serverId, peerId, '/server/docker/images'),
    enabled: Boolean(serverId) && enabled && canAdminRead,
  });
};

export const useDockerVolumes = (serverId: string, enabled = true) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.volumes,
    queryFn: () => peerAwareServerApi<VolumeItem[]>(serverId, peerId, '/server/docker/volumes'),
    enabled: Boolean(serverId) && enabled && canAdminRead,
  });
};

export const useDockerNetworks = (serverId: string, enabled = true) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.networks,
    queryFn: () => peerAwareServerApi<NetworkItem[]>(serverId, peerId, '/server/docker/networks'),
    enabled: Boolean(serverId) && enabled && canAdminRead,
  });
};

export const useDockerStacks = (serverId: string, enabled = true) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.stacks,
    queryFn: () => peerAwareServerApi<StackItem[]>(serverId, peerId, '/server/docker/stacks'),
    enabled: Boolean(serverId) && enabled && canAdminRead,
  });
};

export const useDockerTemplates = (serverId: string, enabled = true) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.templates,
    queryFn: () => peerAwareServerApi<StackTemplate[]>(serverId, peerId, '/server/docker/templates'),
    enabled: Boolean(serverId) && enabled && canAdminRead,
  });
};

export const useDockerCreateOptions = (serverId: string, enabled = true) => {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.createOptions,
    queryFn: () => peerAwareServerApi<DockerCreateOptions>(serverId, peerId, '/server/docker/create-options'),
    enabled: Boolean(serverId) && enabled && canAdminRead,
    staleTime: 30_000,
  });
};
