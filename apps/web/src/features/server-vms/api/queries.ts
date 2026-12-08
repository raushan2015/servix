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
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const V = qk.vms;
export type VmVolume = {
  pool: string;
  name: string;
  path: string;
  capacity: number;
  allocation: number;
};

export const useVmSummary = () =>
  useQuery({
    queryKey: V.summary,
    queryFn: () => api<VmSummary>('/server/vms/summary'),
    refetchInterval: 15_000,
  });
/** Everything below needs libvirt; `on` is summary.libvirt.available. */
export const useVms = (on: boolean) =>
  useQuery({
    queryKey: V.list,
    queryFn: () => api<VmItem[]>('/server/vms'),
    enabled: on,
    refetchInterval: 10_000,
  });
export const useVm = (name: string | undefined) =>
  useQuery({
    queryKey: V.vm(name ?? ''),
    queryFn: () => api<VmDetail>(`/server/vms/${name}`),
    enabled: !!name,
    refetchInterval: 10_000,
  });
/** Edit VM: the saved definition in the shape of the form; read once when the dialog opens (it holds the console password). */
export const useVmConfig = (name: string) =>
  useQuery({
    queryKey: V.config(name),
    queryFn: () => api<VmConfig>(`/server/vms/${name}/config`),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
/** The password is asked for when the person wants to see it, and is not kept afterwards. */
export const useVmLogin = (name: string, enabled: boolean) =>
  useQuery({
    queryKey: [...V.vm(name), 'login'],
    queryFn: () => api<{ login: VmLogin | null }>(`/server/vms/${name}/login`),
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
export const useVmLogs = (name: string, tail: number) =>
  useQuery({
    queryKey: V.logs(name, tail),
    queryFn: () => api<{ logs: string }>(`/server/vms/${name}/logs?tail=${tail}`),
    refetchInterval: 10_000,
  });
export const useVmTasks = () =>
  useQuery({
    queryKey: V.tasks,
    queryFn: () => api<VmTask[]>('/server/vms/tasks'),
    refetchInterval: (q) => (q.state.data?.some((t) => t.state === 'running') ? 2_000 : 30_000),
  });
export const useVmTemplates = () =>
  useQuery({
    queryKey: V.templates,
    queryFn: () => api<VmTemplate[]>('/server/vms/templates'),
    staleTime: Infinity,
  });
export const useVmActivity = (limit: number) =>
  useQuery({
    queryKey: V.activity(limit),
    queryFn: () => api<VmActivity[]>(`/server/vms/activity?limit=${limit}`),
    refetchInterval: 30_000,
  });
export const useSnapshots = (on: boolean, name?: string) =>
  useQuery({
    queryKey: V.snapshots(name),
    queryFn: () =>
      api<(VmSnapshot & { vm: string })[]>(`/server/vms/snapshots${name ? `?name=${name}` : ''}`),
    enabled: on,
    refetchInterval: 60_000,
  });
export const useVmNetworks = (on: boolean) =>
  useQuery({
    queryKey: V.networks,
    queryFn: () => api<VmNetwork[]>('/server/vms/networks'),
    enabled: on,
    refetchInterval: 60_000,
  });
export const useStoragePools = (on: boolean) =>
  useQuery({
    queryKey: V.pools,
    queryFn: () => api<StoragePool[]>('/server/vms/pools'),
    enabled: on,
    refetchInterval: 60_000,
  });
export const useIsos = (on: boolean) =>
  useQuery({
    queryKey: V.isos,
    queryFn: () => api<VmIso[]>('/server/vms/isos'),
    enabled: on,
    refetchInterval: 60_000,
  });
export const useVmVolumes = (on: boolean) =>
  useQuery({
    queryKey: V.volumes,
    queryFn: () => api<VmVolume[]>('/server/vms/volumes'),
    enabled: on,
  });
/** Networks and bridges a VM's network card can be plugged into. */
export const useVmNicSources = () =>
  useQuery({
    queryKey: V.nicSources,
    queryFn: () => api<VmNicSource[]>('/server/vms/nic-sources'),
    staleTime: 30_000,
  });
/** Processors, firmware and devices this server offers a new VM. */
export const useVmCreateOptions = () =>
  useQuery({
    queryKey: V.createOptions,
    queryFn: () => api<VmCreateOptions>('/server/vms/create-options'),
    staleTime: 30_000,
  });
