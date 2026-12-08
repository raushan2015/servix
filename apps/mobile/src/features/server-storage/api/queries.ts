import type {
  NetworkDrivesOverview,
  StorageDriveDetail,
  StorageOverview,
  SwapOverview,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';

export function useStorageOverview(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).storage.overview,
    queryFn: () => serverApi<StorageOverview>(serverId, '/server/storage'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });
}

export function useDriveDetail(serverId: string, driveName: string) {
  return useQuery({
    queryKey: qk(serverId).storage.drive(driveName),
    queryFn: () =>
      serverApi<StorageDriveDetail>(
        serverId,
        `/server/storage/drives/${encodeURIComponent(driveName)}`,
      ),
    enabled: Boolean(serverId && driveName),
  });
}

export function useNetworkDrives(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).storage.networkDrives,
    queryFn: () => serverApi<NetworkDrivesOverview>(serverId, '/server/storage/network-drives'),
    enabled: Boolean(serverId),
  });
}

export function useSwapOverview(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).storage.swap,
    queryFn: () => serverApi<SwapOverview>(serverId, '/server/storage/swap'),
    enabled: Boolean(serverId),
  });
}
