// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ProcessDetail, ProcessEnvVar, ProcessList, ProcessOpenFile, ProcessSocket } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

const K = qk.processes;

/** The whole list every 5 s (the page filters, sorts and pages it in the browser). */
export const useProcesses = (live: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.list),
    queryFn: () => api<ProcessList>('/server/processes'),
    refetchInterval: live ? 5_000 : false,
    enabled: !!activeId,
  });
};

export const useProcessDetail = (pid: number | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.detail(pid ?? 0)),
    queryFn: () => api<ProcessDetail>(`/server/processes/${pid}`),
    enabled: !!activeId && pid != null,
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
};

export const useProcessEnv = (pid: number | null, on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.env(pid ?? 0)),
    queryFn: () => api<ProcessEnvVar[]>(`/server/processes/${pid}/env`),
    enabled: !!activeId && pid != null && on,
    retry: false,
  });
};

export const useProcessFiles = (pid: number | null, on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.files(pid ?? 0)),
    queryFn: () => api<ProcessOpenFile[]>(`/server/processes/${pid}/files`),
    enabled: !!activeId && pid != null && on,
    retry: false,
  });
};

export const useProcessSockets = (pid: number | null, on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.sockets(pid ?? 0)),
    queryFn: () => api<ProcessSocket[]>(`/server/processes/${pid}/sockets`),
    enabled: !!activeId && pid != null && on,
    retry: false,
  });
};
