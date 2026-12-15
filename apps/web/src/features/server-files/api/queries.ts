// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FileContent, FileEntry, FileRoot, FileShareLink, FileStat, FileVersion, StorageInfo } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

const F = qk.files;
const p = (path: string) => encodeURIComponent(path);

function useFilesAccess() {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canRead = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:read'));
  const canDownload = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('files:download'));
  return { activeId, canRead, canDownload };
}

export const useRoots = () => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.roots),
    queryFn: () => serverAwareApi<FileRoot[]>(activeId, '/server/files/roots'),
    enabled: canRead,
    staleTime: 60_000,
  });
};

export const useFolder = (path: string | null, enabled = true) => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.list(path ?? '')),
    queryFn: () => serverAwareApi<FileEntry[]>(activeId, `/server/files/list?path=${p(path!)}`),
    enabled: canRead && !!path && enabled,
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
};

export const useStat = (path: string | null) => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.stat(path ?? '')),
    queryFn: () => serverAwareApi<FileStat>(activeId, `/server/files/stat?path=${p(path!)}`),
    enabled: canRead && !!path,
    retry: false,
  });
};

export const useFileText = (path: string | null) => {
  const { activeId, canDownload } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.text(path ?? '')),
    queryFn: () => serverAwareApi<FileContent>(activeId, `/server/files/read?path=${p(path!)}`),
    enabled: canDownload && !!path,
    retry: false,
    staleTime: Infinity,
  });
};

export const useStorage = (path: string | null) => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.storage(path ?? '')),
    queryFn: () => serverAwareApi<StorageInfo>(activeId, `/server/files/storage?path=${p(path!)}`),
    enabled: canRead && !!path,
    staleTime: 60_000,
  });
};

export const useVersions = (path: string | null) => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.versions(path ?? '')),
    queryFn: () => serverAwareApi<FileVersion[]>(activeId, `/server/files/versions?path=${p(path!)}`),
    enabled: canRead && !!path,
  });
};

export const useSearch = (path: string, q: string) => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.search(path, q)),
    queryFn: () => serverAwareApi<FileEntry[]>(activeId, `/server/files/search?path=${p(path)}&q=${encodeURIComponent(q)}`),
    enabled: canRead && q.trim().length >= 2,
  });
};

/** Download URL (same origin locally; encrypted peer stream endpoint when a remote peer is selected). */
export const downloadUrl = (path: string, inline = false, serverId = 'local') =>
  serverId !== 'local'
    ? `/api/v1/connect/peers/${encodeURIComponent(serverId)}/files/download?path=${p(path)}&inline=${inline ? 1 : 0}`
    : `/api/v1/server/files/download?path=${p(path)}&inline=${inline ? 1 : 0}`;

/** The download links that still work, for whoever may make them. */
export const useFileShares = () => {
  const { activeId, canRead } = useFilesAccess();
  return useQuery({
    queryKey: qk.scoped(activeId, F.shares),
    queryFn: () => serverAwareApi<FileShareLink[]>(activeId, '/server/files/shares'),
    enabled: canRead,
    retry: false,
  });
};
