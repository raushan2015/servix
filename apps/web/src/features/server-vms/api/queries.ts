// Author: RAUSHAN KUMAR CHAUDHARY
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

function useVmAccess() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canSummary = !isRemote || hasScope('vms:summary');
  const canRead = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('vms:read'));
  const canConsole = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('vms:console'));
  return { activeId, canSummary, canRead, canConsole };
}

export const useVmSummary = () => {
  const { activeId, canSummary } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.summary),
    queryFn: () =>
      serverAwareApi<VmSummary>(activeId, '/server/vms/summary', {
        capability: 'server.vms.summary',
      }),
    enabled: canSummary,
    refetchInterval: 15_000,
  });
};

/** Everything below needs libvirt; `on` is summary.libvirt.available. */
export const useVms = (on: boolean) => {
  const { activeId, canSummary } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.list),
    queryFn: () =>
      serverAwareApi<VmItem[]>(activeId, '/server/vms', {
        capability: 'server.vms.list',
      }),
    enabled: on && canSummary,
    refetchInterval: 10_000,
  });
};

export const useVm = (name: string | undefined) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.vm(name ?? '')),
    queryFn: () => serverAwareApi<VmDetail>(activeId, `/server/vms/${encodeURIComponent(name!)}`),
    enabled: canRead && !!name,
    refetchInterval: 10_000,
  });
};

export const useVmConfig = (name: string) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.config(name)),
    queryFn: () => serverAwareApi<VmConfig>(activeId, `/server/vms/${encodeURIComponent(name)}/config`),
    enabled: canRead && !!name,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
};

export const useVmLogin = (name: string, enabled: boolean) => {
  const { activeId, canConsole } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, [...V.vm(name), 'login']),
    queryFn: () => serverAwareApi<{ login: VmLogin | null }>(activeId, `/server/vms/${encodeURIComponent(name)}/login`),
    enabled: canConsole && enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
};

export const useVmLogs = (name: string, tail: number) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.logs(name, tail)),
    queryFn: () =>
      serverAwareApi<{ logs: string }>(activeId, `/server/vms/${encodeURIComponent(name)}/logs?tail=${tail}`),
    enabled: canRead && !!name,
    refetchInterval: 10_000,
  });
};

export const useVmTasks = () => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.tasks),
    queryFn: () => serverAwareApi<VmTask[]>(activeId, '/server/vms/tasks'),
    enabled: canRead,
    refetchInterval: (q) => (q.state.data?.some((t) => t.state === 'running') ? 2_000 : 30_000),
  });
};

export const useVmTemplates = () => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.templates),
    queryFn: () => serverAwareApi<VmTemplate[]>(activeId, '/server/vms/templates'),
    enabled: canRead,
    staleTime: Infinity,
  });
};

export const useVmActivity = (limit: number) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.activity(limit)),
    queryFn: () => serverAwareApi<VmActivity[]>(activeId, `/server/vms/activity?limit=${limit}`),
    enabled: canRead,
    refetchInterval: 30_000,
  });
};

export const useSnapshots = (on: boolean, name?: string) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.snapshots(name)),
    queryFn: () =>
      serverAwareApi<(VmSnapshot & { vm: string })[]>(
        activeId,
        `/server/vms/snapshots${name ? `?name=${encodeURIComponent(name)}` : ''}`,
      ),
    enabled: canRead && on,
    refetchInterval: 60_000,
  });
};

export const useVmNetworks = (on: boolean) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.networks),
    queryFn: () => serverAwareApi<VmNetwork[]>(activeId, '/server/vms/networks'),
    enabled: canRead && on,
    refetchInterval: 60_000,
  });
};

export const useStoragePools = (on: boolean) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.pools),
    queryFn: () => serverAwareApi<StoragePool[]>(activeId, '/server/vms/pools'),
    enabled: canRead && on,
    refetchInterval: 60_000,
  });
};

export const useIsos = (on: boolean) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.isos),
    queryFn: () => serverAwareApi<VmIso[]>(activeId, '/server/vms/isos'),
    enabled: canRead && on,
    refetchInterval: 60_000,
  });
};

export const useVmVolumes = (on: boolean) => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.volumes),
    queryFn: () => serverAwareApi<VmVolume[]>(activeId, '/server/vms/volumes'),
    enabled: canRead && on,
  });
};

export const useVmNicSources = () => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.nicSources),
    queryFn: () => serverAwareApi<VmNicSource[]>(activeId, '/server/vms/nic-sources'),
    enabled: canRead,
    staleTime: 30_000,
  });
};

export const useVmCreateOptions = () => {
  const { activeId, canRead } = useVmAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, V.createOptions),
    queryFn: () => serverAwareApi<VmCreateOptions>(activeId, '/server/vms/create-options'),
    enabled: canRead,
    staleTime: 30_000,
  });
};
