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
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useDockerSummary = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).docker.summary,
    queryFn: () => serverApi<DockerSummary>(serverId, '/server/docker/summary'),
    refetchInterval: 30_000,
    enabled: Boolean(serverId),
  });

export const useContainers = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).docker.containers,
    queryFn: () => serverApi<ContainerItem[]>(serverId, '/server/docker/containers'),
    refetchInterval: 10_000,
    enabled: Boolean(serverId),
  });

export const useDockerUpdates = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).docker.updates,
    queryFn: () => serverApi<DockerUpdates>(serverId, '/server/docker/updates'),
    refetchInterval: (q) => (q.state.data?.checking ? 3_000 : 60_000),
    enabled: Boolean(serverId),
  });

export const useContainer = (serverId: string, id: string | undefined) =>
  useQuery({
    queryKey: qk(serverId).docker.container(id ?? ''),
    queryFn: () => serverApi<ContainerDetail>(serverId, `/server/docker/containers/${id}`),
    enabled: Boolean(serverId) && Boolean(id),
    refetchInterval: 10_000,
  });

export const useContainerLogs = (serverId: string, id: string | undefined, tail = 200) =>
  useQuery({
    queryKey: qk(serverId).docker.logs(id ?? '', tail),
    queryFn: () => serverApi<{ logs: string }>(serverId, `/server/docker/containers/${id}/logs?tail=${tail}`),
    enabled: Boolean(serverId) && Boolean(id),
    refetchInterval: 5_000,
  });

export const useDockerImages = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).docker.images,
    queryFn: () => serverApi<ImageItem[]>(serverId, '/server/docker/images'),
    enabled: Boolean(serverId) && enabled,
  });

export const useDockerVolumes = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).docker.volumes,
    queryFn: () => serverApi<VolumeItem[]>(serverId, '/server/docker/volumes'),
    enabled: Boolean(serverId) && enabled,
  });

export const useDockerNetworks = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).docker.networks,
    queryFn: () => serverApi<NetworkItem[]>(serverId, '/server/docker/networks'),
    enabled: Boolean(serverId) && enabled,
  });

export const useDockerStacks = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).docker.stacks,
    queryFn: () => serverApi<StackItem[]>(serverId, '/server/docker/stacks'),
    enabled: Boolean(serverId) && enabled,
  });

export const useDockerTemplates = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).docker.templates,
    queryFn: () => serverApi<StackTemplate[]>(serverId, '/server/docker/templates'),
    enabled: Boolean(serverId) && enabled,
  });

export const useDockerCreateOptions = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).docker.createOptions,
    queryFn: () => serverApi<DockerCreateOptions>(serverId, '/server/docker/create-options'),
    enabled: Boolean(serverId) && enabled,
    staleTime: 30_000,
  });
