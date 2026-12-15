// Author: RAUSHAN KUMAR CHAUDHARY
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
import { LIVE, qk, qs } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const isThis = ctx?.serverId === serverId;
  const peerId = isThis ? ctx.activePeerId : null;
  const canSummary = !peerId || Boolean(ctx?.hasScope('vms:summary'));
  const canRead =
    !peerId || (Boolean(ctx?.activePeer?.supportsRemoteAdmin) && Boolean(ctx?.hasScope('vms:read')));
  return { peerId, scopeId: scopedServerId(serverId, peerId), canSummary, canRead };
}

export function useVmSummary(serverId: string) {
  const { peerId, scopeId, canSummary } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.summary,
    queryFn: () =>
      peerAwareServerApi<VmSummary>(serverId, peerId, '/server/vms/summary', {
        capability: 'server.vms.summary',
      }),
    enabled: Boolean(serverId) && canSummary,
    refetchInterval: peerId ? 20_000 : LIVE,
  });
}

export function useVms(serverId: string) {
  const { peerId, scopeId, canSummary } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.list,
    queryFn: () =>
      peerAwareServerApi<VmItem[]>(serverId, peerId, '/server/vms', {
        capability: 'server.vms.list',
      }),
    enabled: Boolean(serverId) && canSummary,
    refetchInterval: peerId ? 20_000 : 10_000,
  });
}

export function useVmDetail(serverId: string, name: string) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.detail(name),
    queryFn: () =>
      peerAwareServerApi<VmDetail>(
        serverId,
        peerId,
        `/server/vms/${encodeURIComponent(name)}`,
      ),
    enabled: Boolean(serverId && name) && canRead,
    refetchInterval: 10_000,
  });
}

export function useVmLogs(serverId: string, name: string, tail = 200) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.logs(name, tail),
    queryFn: () =>
      peerAwareServerApi<{ logs: string }>(
        serverId,
        peerId,
        `/server/vms/${encodeURIComponent(name)}/logs?tail=${tail}`,
      ),
    enabled: Boolean(serverId && name) && canRead,
  });
}

export function useVmSnapshots(serverId: string, name?: string) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.snapshots(name),
    queryFn: () =>
      peerAwareServerApi<VmSnapshot[]>(
        serverId,
        peerId,
        `/server/vms/snapshots${qs({ name })}`,
      ),
    enabled: Boolean(serverId) && canRead,
  });
}

export function useVmPools(serverId: string, enabled = true) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.pools,
    queryFn: () =>
      peerAwareServerApi<StoragePool[]>(serverId, peerId, '/server/vms/pools'),
    enabled: Boolean(serverId) && enabled && canRead,
  });
}

export function useVmNetworks(serverId: string, enabled = true) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.networks,
    queryFn: () =>
      peerAwareServerApi<VmNetwork[]>(serverId, peerId, '/server/vms/networks'),
    enabled: Boolean(serverId) && enabled && canRead,
  });
}

export function useVmTemplates(serverId: string, enabled = true) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.templates,
    queryFn: () =>
      peerAwareServerApi<VmTemplate[]>(serverId, peerId, '/server/vms/templates'),
    enabled: Boolean(serverId) && enabled && canRead,
  });
}

export function useVmIsos(serverId: string, enabled = true) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.isos,
    queryFn: () =>
      peerAwareServerApi<VmIso[]>(serverId, peerId, '/server/vms/isos'),
    enabled: Boolean(serverId) && enabled && canRead,
  });
}

export function useVmActivity(serverId: string, limit = 10) {
  const { peerId, scopeId, canRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).vms.activity(limit),
    queryFn: () =>
      peerAwareServerApi<VmActivity[]>(
        serverId,
        peerId,
        `/server/vms/activity?limit=${limit}`,
      ),
    enabled: Boolean(serverId) && canRead,
  });
}
