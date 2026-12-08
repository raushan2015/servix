'use client';

import type { FileContent, FileEntry, FileRoot, FileShareLink, FileStat, FileVersion, StorageInfo } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const F = qk.files;
const p = (path: string) => encodeURIComponent(path);

export const useRoots = () => useQuery({ queryKey: F.roots, queryFn: () => api<FileRoot[]>('/server/files/roots'), staleTime: 60_000 });
export const useFolder = (path: string | null, enabled = true) =>
  useQuery({ queryKey: F.list(path ?? ''), queryFn: () => api<FileEntry[]>(`/server/files/list?path=${p(path!)}`), enabled: !!path && enabled, placeholderData: keepPreviousData, refetchInterval: 15_000 });
export const useStat = (path: string | null) => useQuery({ queryKey: F.stat(path ?? ''), queryFn: () => api<FileStat>(`/server/files/stat?path=${p(path!)}`), enabled: !!path, retry: false });
export const useFileText = (path: string | null) =>
  useQuery({ queryKey: F.text(path ?? ''), queryFn: () => api<FileContent>(`/server/files/read?path=${p(path!)}`), enabled: !!path, retry: false, staleTime: Infinity });
export const useStorage = (path: string | null) => useQuery({ queryKey: F.storage(path ?? ''), queryFn: () => api<StorageInfo>(`/server/files/storage?path=${p(path!)}`), enabled: !!path, staleTime: 60_000 });
export const useVersions = (path: string | null) => useQuery({ queryKey: F.versions(path ?? ''), queryFn: () => api<FileVersion[]>(`/server/files/versions?path=${p(path!)}`), enabled: !!path });
export const useSearch = (path: string, q: string) =>
  useQuery({ queryKey: F.search(path, q), queryFn: () => api<FileEntry[]>(`/server/files/search?path=${p(path)}&q=${encodeURIComponent(q)}`), enabled: q.trim().length >= 2 });

/** Download URL (same origin; the session cookie authorises it). */
export const downloadUrl = (path: string, inline = false) => `/api/v1/server/files/download?path=${p(path)}&inline=${inline ? 1 : 0}`;
/** The download links that still work, for whoever may make them. */
export const useFileShares = () => useQuery({ queryKey: F.shares, queryFn: () => api<FileShareLink[]>('/server/files/shares'), retry: false });
