'use client';

import type { EncryptionOverview, FsInfo, MountContents, NetworkDrivesOverview, NfsExportsOverview, StorageDriveDetail, StorageOverview, SwapOverview } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const S = qk.storage;

export const useStorageOverview = () =>
  useQuery({ queryKey: S.overview, queryFn: () => api<StorageOverview>('/server/storage'), refetchInterval: 30_000 });

/** One drive with its SMART report. */
export const useDrive = (name: string | null) =>
  useQuery({
    queryKey: S.drive(name ?? ''),
    queryFn: () => api<StorageDriveDetail>(`/server/storage/drives/${encodeURIComponent(name!)}`),
    enabled: !!name,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

export const useFsInfo = (device: string | null) =>
  useQuery({
    queryKey: S.fs(device ?? ''),
    queryFn: () => api<FsInfo>(`/server/storage/fs?device=${encodeURIComponent(device!)}`),
    enabled: !!device,
    placeholderData: keepPreviousData,
  });

export const useMountContents = (mountPoint: string | null, path = '') =>
  useQuery({
    queryKey: S.contents(mountPoint ?? '', path),
    queryFn: () => api<MountContents>(`/server/storage/contents?mountPoint=${encodeURIComponent(mountPoint!)}&path=${encodeURIComponent(path)}`),
    enabled: !!mountPoint && mountPoint !== 'swap',
    placeholderData: keepPreviousData,
  });

/** Swap areas, their use, memory and swappiness (while the Swap window is open). */
export const useSwapOverview = (on: boolean) => useQuery({ queryKey: S.swap, queryFn: () => api<SwapOverview>('/server/storage/swap'), enabled: on, refetchInterval: 5000 });

/** NFS and SMB shares of other machines mounted or saved here (while the Network Drives window is open). */
export const useNetworkDrives = (on: boolean) => useQuery({ queryKey: S.networkDrives, queryFn: () => api<NetworkDrivesOverview>('/server/storage/network-drives'), enabled: on, refetchInterval: 10_000 });

/** This server's folders shared over NFS (while the NFS Shares window is open). */
export const useNfsExports = (on: boolean) => useQuery({ queryKey: S.nfsExports, queryFn: () => api<NfsExportsOverview>('/server/storage/nfs-exports'), enabled: on, refetchInterval: 10_000 });

/** LUKS-encrypted drives and the free drives that can be encrypted (while the Encrypted Drives window is open). */
export const useEncryptedDrives = (on: boolean) => useQuery({ queryKey: S.encrypted, queryFn: () => api<EncryptionOverview>('/server/storage/encrypted'), enabled: on, refetchInterval: 10_000 });
