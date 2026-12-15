// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigDirEntry, ConfigFile } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useConfigFile = (path: string | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.configFiles.file(path ?? '')),
    queryFn: () => api<ConfigFile>(`/server/config-files?path=${encodeURIComponent(path!)}`),
    enabled: !!activeId && !!path,
    retry: false,
  });
};

export const useConfigDir = (path: string | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.configFiles.dir(path ?? '')),
    queryFn: () => api<ConfigDirEntry[]>(`/server/config-files/list?path=${encodeURIComponent(path!)}`),
    enabled: !!activeId && !!path,
    retry: false,
  });
};
