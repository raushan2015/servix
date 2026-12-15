// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { EncryptionOverview, FsInfo, MountContents, NetworkDrivesOverview, NfsExportsOverview, StorageDriveDetail, StorageOverview, SwapOverview } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

const S = qk.storage;

export const useStorageOverview = () => {
  const { api, key, can } = useServerApi();
  return useQuery({
    queryKey: key(S.overview),
    queryFn: () => api<StorageOverview>('/server/storage'),
    enabled: can('storage:read'),
    refetchInterval: 30_000,
  });
};

/** One drive with its SMART report. */
export const useDrive = (name: string | null) => {
  const { api, key, can } = useServerApi();
  return useQuery({
    queryKey: key(S.drive(name ?? '')),
    queryFn: () => api<StorageDriveDetail>(`/server/storage/drives/${encodeURIComponent(name!)}`),
    enabled: can('storage:read') && !!name,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
};

export const useFsInfo = (device: string | null) => {
  const { api, key, can } = useServerApi();
  return useQuery({
    queryKey: key(S.fs(device ?? '')),
    queryFn: () => api<FsInfo>(`/server/storage/fs?device=${encodeURIComponent(device!)}`),
    enabled: can('storage:read') && !!device,
    placeholderData: keepPreviousData,
  });
};

export const useMountContents = (mountPoint: string | null, path = '') => {
  const { api, key, can } = useServerApi();
  return useQuery({
    queryKey: key(S.contents(mountPoint ?? '', path)),
    queryFn: () => api<MountContents>(`/server/storage/contents?mountPoint=${encodeURIComponent(mountPoint!)}&path=${encodeURIComponent(path)}`),
    enabled: can('storage:read') && !!mountPoint && mountPoint !== 'swap',
    placeholderData: keepPreviousData,
  });
};

/** Swap areas, their use, memory and swappiness (while the Swap window is open). */
export const useSwapOverview = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(S.swap), queryFn: () => api<SwapOverview>('/server/storage/swap'), enabled: can('storage:read') && on, refetchInterval: 5000 });
};

/** NFS and SMB shares of other machines mounted or saved here (while the Network Drives window is open). */
export const useNetworkDrives = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(S.networkDrives), queryFn: () => api<NetworkDrivesOverview>('/server/storage/network-drives'), enabled: can('storage:read') && on, refetchInterval: 10_000 });
};

/** This server's folders shared over NFS (while the NFS Shares window is open). */
export const useNfsExports = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(S.nfsExports), queryFn: () => api<NfsExportsOverview>('/server/storage/nfs-exports'), enabled: can('storage:read') && on, refetchInterval: 10_000 });
};

/** LUKS-encrypted drives and the free drives that can be encrypted (while the Encrypted Drives window is open). */
export const useEncryptedDrives = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(S.encrypted), queryFn: () => api<EncryptionOverview>('/server/storage/encrypted'), enabled: can('storage:read') && on, refetchInterval: 10_000 });
};
