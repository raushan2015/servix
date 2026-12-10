'use client';

import type {
  StoragePool,
  VmActivity,
  VmConfig,
  VmCreateOptions,
  VmDetail,
  VmIso,
  VmItem,
  VmLogin,
  VmNetwork,
  VmNicSource,
  VmSnapshot,
  VmSummary,
  VmTask,
  VmTemplate,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const V = qk.vms;
export type VmVolume = {
  pool: string;
  name: string;
  path: string;
  capacity: number;
  allocation: number;
};

export const useVmSummary = () => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, V.summary),
    queryFn: () => serverAwareApi<VmSummary>(activeId, '/server/vms/summary', { capability: 'server.vms.summary' }),
    refetchInterval: 15_000,
  });
};

/** Everything below needs libvirt; `on` is summary.libvirt.available. */
export const useVms = (on: boolean) => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, V.list),
    queryFn: () => serverAwareApi<VmItem[]>(activeId, '/server/vms', { capability: 'server.vms.list' }),
    enabled: on,
    refetchInterval: 10_000,
  });
};

export const useVm = (name: string | undefined) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.vm(name ?? ''),
    queryFn: () => api<VmDetail>(`/server/vms/${name}`),
    enabled: !isRemote && !!name,
    refetchInterval: 10_000,
  });
};

export const useVmConfig = (name: string) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.config(name),
    queryFn: () => api<VmConfig>(`/server/vms/${name}/config`),
    enabled: !isRemote && !!name,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
};

export const useVmLogin = (name: string, enabled: boolean) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: [...V.vm(name), 'login'],
    queryFn: () => api<{ login: VmLogin | null }>(`/server/vms/${name}/login`),
    enabled: !isRemote && enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
};

export const useVmLogs = (name: string, tail: number) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.logs(name, tail),
    queryFn: () => api<{ logs: string }>(`/server/vms/${name}/logs?tail=${tail}`),
    enabled: !isRemote && !!name,
    refetchInterval: 10_000,
  });
};

export const useVmTasks = () => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.tasks,
    queryFn: () => api<VmTask[]>('/server/vms/tasks'),
    enabled: !isRemote,
    refetchInterval: (q) => (q.state.data?.some((t) => t.state === 'running') ? 2_000 : 30_000),
  });
};

export const useVmTemplates = () => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.templates,
    queryFn: () => api<VmTemplate[]>('/server/vms/templates'),
    enabled: !isRemote,
    staleTime: Infinity,
  });
};

export const useVmActivity = (limit: number) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.activity(limit),
    queryFn: () => api<VmActivity[]>(`/server/vms/activity?limit=${limit}`),
    enabled: !isRemote,
    refetchInterval: 30_000,
  });
};

export const useSnapshots = (on: boolean, name?: string) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.snapshots(name),
    queryFn: () => api<(VmSnapshot & { vm: string })[]>(`/server/vms/snapshots${name ? `?name=${name}` : ''}`),
    enabled: !isRemote && on,
    refetchInterval: 60_000,
  });
};

export const useVmNetworks = (on: boolean) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.networks,
    queryFn: () => api<VmNetwork[]>('/server/vms/networks'),
    enabled: !isRemote && on,
    refetchInterval: 60_000,
  });
};

export const useStoragePools = (on: boolean) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.pools,
    queryFn: () => api<StoragePool[]>('/server/vms/pools'),
    enabled: !isRemote && on,
    refetchInterval: 60_000,
  });
};

export const useIsos = (on: boolean) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.isos,
    queryFn: () => api<VmIso[]>('/server/vms/isos'),
    enabled: !isRemote && on,
    refetchInterval: 60_000,
  });
};

export const useVmVolumes = (on: boolean) => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.volumes,
    queryFn: () => api<VmVolume[]>('/server/vms/volumes'),
    enabled: !isRemote && on,
  });
};

export const useVmNicSources = () => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.nicSources,
    queryFn: () => api<VmNicSource[]>('/server/vms/nic-sources'),
    enabled: !isRemote,
    staleTime: 30_000,
  });
};

export const useVmCreateOptions = () => {
  const { isRemote } = useActiveServer();
  return useQuery({
    queryKey: V.createOptions,
    queryFn: () => api<VmCreateOptions>('/server/vms/create-options'),
    enabled: !isRemote,
    staleTime: 30_000,
  });
};
