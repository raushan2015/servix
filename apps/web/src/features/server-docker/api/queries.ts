'use client';

import type { ContainerDetail, ContainerItem, ContainerSettings, DockerCreateOptions, DockerEngineSettings, DockerSummary, DockerUpdates, ImageItem, NetworkItem, RegistryItem, StackFile, StackItem, StackTemplate, VolumeItem } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const D = qk.docker;
export const useDockerSummary = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, D.summary),
    queryFn: () => serverAwareApi<DockerSummary>(activeId, '/server/docker/summary', { capability: 'server.docker.summary' }),
    refetchInterval: 30_000,
  });
};

export const useContainers = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, D.containers),
    queryFn: () => serverAwareApi<ContainerItem[]>(activeId, '/server/docker/containers', { capability: 'server.docker.containers' }),
    refetchInterval: 10_000,
  });
};

/** When the containers were last checked for newer images; local server only. */
export const useDockerUpdates = () => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: D.updates,
    queryFn: () => api<DockerUpdates>('/server/docker/updates'),
    enabled: !isRemote,
    refetchInterval: (q) => (q.state.data?.checking ? 3_000 : 60_000),
  });
};

export const useContainer = (id: string | undefined) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: D.container(id ?? ''),
    queryFn: () => api<ContainerDetail>(`/server/docker/containers/${id}`),
    enabled: !isRemote && !!id,
    refetchInterval: 10_000,
  });
};

export const useContainerLogs = (id: string, tail: number) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: D.logs(id, tail),
    queryFn: () => api<{ logs: string }>(`/server/docker/containers/${id}/logs?tail=${tail}`),
    enabled: !isRemote && !!id,
    refetchInterval: 5_000,
  });
};

export const useContainerInspect = (id: string) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: D.inspect(id),
    queryFn: () => api<unknown>(`/server/docker/containers/${id}/inspect`),
    enabled: !isRemote && !!id,
  });
};

/** What Edit Container starts from; read anew each time the dialog opens. */
export const useContainerSettings = (id: string | undefined) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: D.settings(id ?? ''),
    queryFn: () => api<ContainerSettings>(`/server/docker/containers/${id}/settings`),
    enabled: !isRemote && !!id,
    gcTime: 0,
    staleTime: Infinity,
  });
};

export const useImages = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.images, queryFn: () => api<ImageItem[]>('/server/docker/images'), enabled: !isRemote, refetchInterval: 60_000 });
};

export const useVolumes = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.volumes, queryFn: () => api<VolumeItem[]>('/server/docker/volumes'), enabled: !isRemote, refetchInterval: 60_000 });
};

export const useNetworks = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.networks, queryFn: () => api<NetworkItem[]>('/server/docker/networks'), enabled: !isRemote, refetchInterval: 60_000 });
};

export const useStacks = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.stacks, queryFn: () => api<StackItem[]>('/server/docker/stacks'), enabled: !isRemote, refetchInterval: 20_000 });
};

export const useStackTemplates = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.templates, queryFn: () => api<StackTemplate[]>('/server/docker/templates'), enabled: !isRemote, staleTime: Infinity });
};

export const useRegistries = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.registries, queryFn: () => api<RegistryItem[]>('/server/docker/registries'), enabled: !isRemote });
};

/** What the server can give a container; asked once when the dialog opens. */
export const useDockerCreateOptions = () => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.createOptions, queryFn: () => api<DockerCreateOptions>('/server/docker/create-options'), enabled: !isRemote, staleTime: 30_000 });
};

export const useStackFile = (name: string) => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.stackFile(name), queryFn: () => api<StackFile>(`/server/docker/stacks/${encodeURIComponent(name)}/file`), enabled: !isRemote && !!name, gcTime: 0 });
};

/** Engine settings; `watch` polls while Docker is restarting. */
export const useEngineSettings = (watch = false) => {
  const { isRemote } = useActiveServer();
  return useQuery({ queryKey: D.engine, queryFn: () => api<DockerEngineSettings>('/server/docker/engine'), enabled: !isRemote, refetchInterval: watch ? 3_000 : false, retry: watch ? 100 : 1 });
};
