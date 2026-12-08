'use client';

import type { ConfigDirEntry, ConfigFile } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useConfigFile = (path: string | null) => useQuery({ queryKey: qk.configFiles.file(path ?? ''), queryFn: () => api<ConfigFile>(`/server/config-files?path=${encodeURIComponent(path!)}`), enabled: !!path, retry: false });
export const useConfigDir = (path: string | null) => useQuery({ queryKey: qk.configFiles.dir(path ?? ''), queryFn: () => api<ConfigDirEntry[]>(`/server/config-files/list?path=${encodeURIComponent(path!)}`), enabled: !!path, retry: false });
