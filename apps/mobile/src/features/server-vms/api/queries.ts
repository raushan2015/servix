import type {
  StoragePool,
  VmActivity,
  VmDetail,
  VmIso,
  VmItem,
  VmNetwork,
  VmSnapshot,
  VmSummary,
  VmTemplate,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { LIVE, qk, qs } from '@/lib/query-keys';

export function useVmSummary(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).vms.summary,
    queryFn: () => serverApi<VmSummary>(serverId, '/server/vms/summary'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });
}

export function useVms(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).vms.list,
    queryFn: () => serverApi<VmItem[]>(serverId, '/server/vms'),
    enabled: Boolean(serverId),
    refetchInterval: 10_000,
  });
}

export function useVmDetail(serverId: string, name: string) {
  return useQuery({
    queryKey: qk(serverId).vms.detail(name),
    queryFn: () =>
      serverApi<VmDetail>(serverId, `/server/vms/${encodeURIComponent(name)}`),
    enabled: Boolean(serverId && name),
    refetchInterval: 10_000,
  });
}

export function useVmLogs(serverId: string, name: string, tail = 200) {
  return useQuery({
    queryKey: qk(serverId).vms.logs(name, tail),
    queryFn: () =>
      serverApi<{ logs: string }>(
        serverId,
        `/server/vms/${encodeURIComponent(name)}/logs?tail=${tail}`,
      ),
    enabled: Boolean(serverId && name),
  });
}

export function useVmSnapshots(serverId: string, name?: string) {
  return useQuery({
    queryKey: qk(serverId).vms.snapshots(name),
    queryFn: () =>
      serverApi<VmSnapshot[]>(serverId, `/server/vms/snapshots${qs({ name })}`),
    enabled: Boolean(serverId),
  });
}

export function useVmPools(serverId: string, enabled = true) {
  return useQuery({
    queryKey: qk(serverId).vms.pools,
    queryFn: () => serverApi<StoragePool[]>(serverId, '/server/vms/pools'),
    enabled: Boolean(serverId) && enabled,
  });
}

export function useVmNetworks(serverId: string, enabled = true) {
  return useQuery({
    queryKey: qk(serverId).vms.networks,
    queryFn: () => serverApi<VmNetwork[]>(serverId, '/server/vms/networks'),
    enabled: Boolean(serverId) && enabled,
  });
}

export function useVmTemplates(serverId: string, enabled = true) {
  return useQuery({
    queryKey: qk(serverId).vms.templates,
    queryFn: () => serverApi<VmTemplate[]>(serverId, '/server/vms/templates'),
    enabled: Boolean(serverId) && enabled,
  });
}

export function useVmIsos(serverId: string, enabled = true) {
  return useQuery({
    queryKey: qk(serverId).vms.isos,
    queryFn: () => serverApi<VmIso[]>(serverId, '/server/vms/isos'),
    enabled: Boolean(serverId) && enabled,
  });
}

export function useVmActivity(serverId: string, limit = 10) {
  return useQuery({
    queryKey: qk(serverId).vms.activity(limit),
    queryFn: () =>
      serverApi<VmActivity[]>(serverId, `/server/vms/activity?limit=${limit}`),
    enabled: Boolean(serverId),
  });
}
