'use client';

import type { ContainerDetail, ContainerItem, ContainerSettings, DockerCreateOptions, DockerEngineSettings, DockerSummary, DockerUpdates, ImageItem, NetworkItem, RegistryItem, StackFile, StackItem, StackTemplate, VolumeItem } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const D = qk.docker;
export const useDockerSummary = () => useQuery({ queryKey: D.summary, queryFn: () => api<DockerSummary>('/server/docker/summary'), refetchInterval: 30_000 });
export const useContainers = () => useQuery({ queryKey: D.containers, queryFn: () => api<ContainerItem[]>('/server/docker/containers'), refetchInterval: 10_000 });
/** When the containers were last checked for newer images; polled faster while a check runs. */
export const useDockerUpdates = () =>
  useQuery({ queryKey: D.updates, queryFn: () => api<DockerUpdates>('/server/docker/updates'), refetchInterval: (q) => (q.state.data?.checking ? 3_000 : 60_000) });
export const useContainer = (id: string | undefined) =>
  useQuery({ queryKey: D.container(id ?? ''), queryFn: () => api<ContainerDetail>(`/server/docker/containers/${id}`), enabled: !!id, refetchInterval: 10_000 });
export const useContainerLogs = (id: string, tail: number) =>
  useQuery({ queryKey: D.logs(id, tail), queryFn: () => api<{ logs: string }>(`/server/docker/containers/${id}/logs?tail=${tail}`), refetchInterval: 5_000 });
export const useContainerInspect = (id: string) => useQuery({ queryKey: D.inspect(id), queryFn: () => api<unknown>(`/server/docker/containers/${id}/inspect`) });
/** What Edit Container starts from; read anew each time the dialog opens. */
export const useContainerSettings = (id: string | undefined) =>
  useQuery({ queryKey: D.settings(id ?? ''), queryFn: () => api<ContainerSettings>(`/server/docker/containers/${id}/settings`), enabled: !!id, gcTime: 0, staleTime: Infinity });
export const useImages = () => useQuery({ queryKey: D.images, queryFn: () => api<ImageItem[]>('/server/docker/images'), refetchInterval: 60_000 });
export const useVolumes = () => useQuery({ queryKey: D.volumes, queryFn: () => api<VolumeItem[]>('/server/docker/volumes'), refetchInterval: 60_000 });
export const useNetworks = () => useQuery({ queryKey: D.networks, queryFn: () => api<NetworkItem[]>('/server/docker/networks'), refetchInterval: 60_000 });
export const useStacks = () => useQuery({ queryKey: D.stacks, queryFn: () => api<StackItem[]>('/server/docker/stacks'), refetchInterval: 20_000 });
export const useStackTemplates = () => useQuery({ queryKey: D.templates, queryFn: () => api<StackTemplate[]>('/server/docker/templates'), staleTime: Infinity });
export const useRegistries = () => useQuery({ queryKey: D.registries, queryFn: () => api<RegistryItem[]>('/server/docker/registries') });
/** What the server can give a container; asked once when the dialog opens. */
export const useDockerCreateOptions = () => useQuery({ queryKey: D.createOptions, queryFn: () => api<DockerCreateOptions>('/server/docker/create-options'), staleTime: 30_000 });
export const useStackFile = (name: string) => useQuery({ queryKey: D.stackFile(name), queryFn: () => api<StackFile>(`/server/docker/stacks/${encodeURIComponent(name)}/file`), gcTime: 0 });
/** Engine settings; `watch` polls while Docker is restarting. */
export const useEngineSettings = (watch = false) => useQuery({ queryKey: D.engine, queryFn: () => api<DockerEngineSettings>('/server/docker/engine'), refetchInterval: watch ? 3_000 : false, retry: watch ? 100 : 1 });
