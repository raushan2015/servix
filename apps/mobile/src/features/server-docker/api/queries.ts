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
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const peerId = ctx?.serverId === serverId ? ctx.activePeerId : null;
  return { peerId, scopeId: scopedServerId(serverId, peerId) };
}

export const useDockerSummary = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.summary,
    queryFn: () =>
      peerAwareServerApi<DockerSummary>(serverId, peerId, '/server/docker/summary', {
        capability: 'server.docker.summary',
      }),
    refetchInterval: 30_000,
    enabled: Boolean(serverId),
  });
};

export const useContainers = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.containers,
    queryFn: () =>
      peerAwareServerApi<ContainerItem[]>(serverId, peerId, '/server/docker/containers', {
        capability: 'server.docker.containers',
      }),
    refetchInterval: peerId ? 20_000 : 10_000,
    enabled: Boolean(serverId),
  });
};

export const useDockerUpdates = (serverId: string) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.updates,
    queryFn: () => serverApi<DockerUpdates>(serverId, '/server/docker/updates'),
    refetchInterval: (q) => (q.state.data?.checking ? 3_000 : 60_000),
    enabled: Boolean(serverId) && !peerId,
  });
};

export const useContainer = (serverId: string, id: string | undefined) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.container(id ?? ''),
    queryFn: () => serverApi<ContainerDetail>(serverId, `/server/docker/containers/${id}`),
    enabled: Boolean(serverId) && Boolean(id) && !peerId,
    refetchInterval: 10_000,
  });
};

export const useContainerLogs = (serverId: string, id: string | undefined, tail = 200) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.logs(id ?? '', tail),
    queryFn: () => serverApi<{ logs: string }>(serverId, `/server/docker/containers/${id}/logs?tail=${tail}`),
    enabled: Boolean(serverId) && Boolean(id) && !peerId,
    refetchInterval: 5_000,
  });
};

export const useDockerImages = (serverId: string, enabled = true) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.images,
    queryFn: () => serverApi<ImageItem[]>(serverId, '/server/docker/images'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
};

export const useDockerVolumes = (serverId: string, enabled = true) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.volumes,
    queryFn: () => serverApi<VolumeItem[]>(serverId, '/server/docker/volumes'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
};

export const useDockerNetworks = (serverId: string, enabled = true) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.networks,
    queryFn: () => serverApi<NetworkItem[]>(serverId, '/server/docker/networks'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
};

export const useDockerStacks = (serverId: string, enabled = true) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.stacks,
    queryFn: () => serverApi<StackItem[]>(serverId, '/server/docker/stacks'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
};

export const useDockerTemplates = (serverId: string, enabled = true) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.templates,
    queryFn: () => serverApi<StackTemplate[]>(serverId, '/server/docker/templates'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
};

export const useDockerCreateOptions = (serverId: string, enabled = true) => {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).docker.createOptions,
    queryFn: () => serverApi<DockerCreateOptions>(serverId, '/server/docker/create-options'),
    enabled: Boolean(serverId) && enabled && !peerId,
    staleTime: 30_000,
  });
};
