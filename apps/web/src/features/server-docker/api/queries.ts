// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  ContainerDetail,
  ContainerItem,
  ContainerSettings,
  DockerCreateOptions,
  DockerEngineSettings,
  DockerSummary,
  DockerUpdates,
  ImageItem,
  NetworkItem,
  RegistryItem,
  StackFile,
  StackItem,
  StackTemplate,
  VolumeItem,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const D = qk.docker;

function useRemoteDockerReady() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canRead = !isRemote || hasScope('docker:read');
  const canAdminProtocol = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('docker:read'));
  return { activeId, canRead, canAdminProtocol };
}

export const useDockerSummary = () => {
  const { activeId, canRead } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.summary),
    queryFn: () =>
      serverAwareApi<DockerSummary>(activeId, '/server/docker/summary', { capability: 'server.docker.summary' }),
    enabled: canRead,
    refetchInterval: 30_000,
  });
};

export const useContainers = () => {
  const { activeId, canRead } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.containers),
    queryFn: () =>
      serverAwareApi<ContainerItem[]>(activeId, '/server/docker/containers', {
        capability: 'server.docker.containers',
      }),
    enabled: canRead,
    refetchInterval: 10_000,
  });
};

/** When the containers were last checked for newer images. */
export const useDockerUpdates = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.updates),
    queryFn: () => serverAwareApi<DockerUpdates>(activeId, '/server/docker/updates'),
    enabled: canAdminProtocol,
    refetchInterval: (q) => (q.state.data?.checking ? 3_000 : 60_000),
  });
};

export const useContainer = (id: string | undefined) => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.container(id ?? '')),
    queryFn: () => serverAwareApi<ContainerDetail>(activeId, `/server/docker/containers/${id}`),
    enabled: canAdminProtocol && !!id,
    refetchInterval: 10_000,
  });
};

export const useContainerLogs = (id: string, tail: number) => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.logs(id, tail)),
    queryFn: () => serverAwareApi<{ logs: string }>(activeId, `/server/docker/containers/${id}/logs?tail=${tail}`),
    enabled: canAdminProtocol && !!id,
    refetchInterval: 5_000,
  });
};

export const useContainerInspect = (id: string) => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.inspect(id)),
    queryFn: () => serverAwareApi<unknown>(activeId, `/server/docker/containers/${id}/inspect`),
    enabled: canAdminProtocol && !!id,
  });
};

/** What Edit Container starts from; read anew each time the dialog opens. */
export const useContainerSettings = (id: string | undefined) => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.settings(id ?? '')),
    queryFn: () => serverAwareApi<ContainerSettings>(activeId, `/server/docker/containers/${id}/settings`),
    enabled: canAdminProtocol && !!id,
    gcTime: 0,
    staleTime: Infinity,
  });
};

export const useImages = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.images),
    queryFn: () => serverAwareApi<ImageItem[]>(activeId, '/server/docker/images'),
    enabled: canAdminProtocol,
    refetchInterval: 60_000,
  });
};

export const useVolumes = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.volumes),
    queryFn: () => serverAwareApi<VolumeItem[]>(activeId, '/server/docker/volumes'),
    enabled: canAdminProtocol,
    refetchInterval: 60_000,
  });
};

export const useNetworks = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.networks),
    queryFn: () => serverAwareApi<NetworkItem[]>(activeId, '/server/docker/networks'),
    enabled: canAdminProtocol,
    refetchInterval: 60_000,
  });
};

export const useStacks = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.stacks),
    queryFn: () => serverAwareApi<StackItem[]>(activeId, '/server/docker/stacks'),
    enabled: canAdminProtocol,
    refetchInterval: 20_000,
  });
};

export const useStackTemplates = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.templates),
    queryFn: () => serverAwareApi<StackTemplate[]>(activeId, '/server/docker/templates'),
    enabled: canAdminProtocol,
    staleTime: Infinity,
  });
};

export const useRegistries = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.registries),
    queryFn: () => serverAwareApi<RegistryItem[]>(activeId, '/server/docker/registries'),
    enabled: canAdminProtocol,
  });
};

/** What the server can give a container; asked once when the dialog opens. */
export const useDockerCreateOptions = () => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.createOptions),
    queryFn: () => serverAwareApi<DockerCreateOptions>(activeId, '/server/docker/create-options'),
    enabled: canAdminProtocol,
    staleTime: 30_000,
  });
};

export const useStackFile = (name: string) => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.stackFile(name)),
    queryFn: () => serverAwareApi<StackFile>(activeId, `/server/docker/stacks/${encodeURIComponent(name)}/file`),
    enabled: canAdminProtocol && !!name,
    gcTime: 0,
  });
};

/** Engine settings; `watch` polls while Docker is restarting. */
export const useEngineSettings = (watch = false) => {
  const { activeId, canAdminProtocol } = useRemoteDockerReady();
  return useQuery({
    queryKey: qk.scoped(activeId, D.engine),
    queryFn: () => serverAwareApi<DockerEngineSettings>(activeId, '/server/docker/engine'),
    enabled: canAdminProtocol,
    refetchInterval: watch ? 3_000 : false,
    retry: watch ? 100 : 1,
  });
};
