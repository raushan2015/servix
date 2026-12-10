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
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { serverApi } from '@/lib/api';
import { LIVE, qk, qs } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const peerId = ctx?.serverId === serverId ? ctx.activePeerId : null;
  return { peerId, scopeId: scopedServerId(serverId, peerId) };
}

export function useVmSummary(serverId: string) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.summary,
    queryFn: () =>
      peerAwareServerApi<VmSummary>(serverId, peerId, '/server/vms/summary', {
        capability: 'server.vms.summary',
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 20_000 : LIVE,
  });
}

export function useVms(serverId: string) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.list,
    queryFn: () =>
      peerAwareServerApi<VmItem[]>(serverId, peerId, '/server/vms', {
        capability: 'server.vms.list',
      }),
    enabled: Boolean(serverId),
    refetchInterval: peerId ? 20_000 : 10_000,
  });
}

export function useVmDetail(serverId: string, name: string) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.detail(name),
    queryFn: () =>
      serverApi<VmDetail>(serverId, `/server/vms/${encodeURIComponent(name)}`),
    enabled: Boolean(serverId && name) && !peerId,
    refetchInterval: 10_000,
  });
}

export function useVmLogs(serverId: string, name: string, tail = 200) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.logs(name, tail),
    queryFn: () =>
      serverApi<{ logs: string }>(
        serverId,
        `/server/vms/${encodeURIComponent(name)}/logs?tail=${tail}`,
      ),
    enabled: Boolean(serverId && name) && !peerId,
  });
}

export function useVmSnapshots(serverId: string, name?: string) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.snapshots(name),
    queryFn: () =>
      serverApi<VmSnapshot[]>(serverId, `/server/vms/snapshots${qs({ name })}`),
    enabled: Boolean(serverId) && !peerId,
  });
}

export function useVmPools(serverId: string, enabled = true) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.pools,
    queryFn: () => serverApi<StoragePool[]>(serverId, '/server/vms/pools'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
}

export function useVmNetworks(serverId: string, enabled = true) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.networks,
    queryFn: () => serverApi<VmNetwork[]>(serverId, '/server/vms/networks'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
}

export function useVmTemplates(serverId: string, enabled = true) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.templates,
    queryFn: () => serverApi<VmTemplate[]>(serverId, '/server/vms/templates'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
}

export function useVmIsos(serverId: string, enabled = true) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.isos,
    queryFn: () => serverApi<VmIso[]>(serverId, '/server/vms/isos'),
    enabled: Boolean(serverId) && enabled && !peerId,
  });
}

export function useVmActivity(serverId: string, limit = 10) {
  const { peerId, scopeId } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.activity(limit),
    queryFn: () =>
      serverApi<VmActivity[]>(serverId, `/server/vms/activity?limit=${limit}`),
    enabled: Boolean(serverId) && !peerId,
  });
}
