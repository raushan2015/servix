// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  NetworkDrivesOverview,
  StorageDriveDetail,
  StorageOverview,
  SwapOverview,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { LIVE, qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

function useStoragePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const isThis = ctx?.serverId === serverId;
  const peerId = isThis ? ctx.activePeerId : null;
  const canRead =
    !peerId || (Boolean(ctx?.activePeer?.supportsRemoteAdmin) && Boolean(ctx?.hasScope('storage:read')));
  return { peerId, scopeId: scopedServerId(serverId, peerId), canRead };
}

export function useStorageOverview(serverId: string) {
  const { peerId, scopeId, canRead } = useStoragePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).storage.overview,
    queryFn: () =>
      peerAwareServerApi<StorageOverview>(serverId, peerId, '/server/storage'),
    enabled: Boolean(serverId) && canRead,
    refetchInterval: peerId ? 30_000 : LIVE,
  });
}

export function useDriveDetail(serverId: string, driveName: string) {
  const { peerId, scopeId, canRead } = useStoragePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).storage.drive(driveName),
    queryFn: () =>
      peerAwareServerApi<StorageDriveDetail>(
        serverId,
        peerId,
        `/server/storage/drives/${encodeURIComponent(driveName)}`,
      ),
    enabled: Boolean(serverId && driveName) && canRead,
  });
}

export function useNetworkDrives(serverId: string) {
  const { peerId, scopeId, canRead } = useStoragePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).storage.networkDrives,
    queryFn: () =>
      peerAwareServerApi<NetworkDrivesOverview>(
        serverId,
        peerId,
        '/server/storage/network-drives',
      ),
    enabled: Boolean(serverId) && canRead,
  });
}

export function useSwapOverview(serverId: string) {
  const { peerId, scopeId, canRead } = useStoragePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).storage.swap,
    queryFn: () =>
      peerAwareServerApi<SwapOverview>(serverId, peerId, '/server/storage/swap'),
    enabled: Boolean(serverId) && canRead,
  });
}
