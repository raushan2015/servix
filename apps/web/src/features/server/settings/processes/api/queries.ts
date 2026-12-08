'use client';

import type { ProcessDetail, ProcessEnvVar, ProcessList, ProcessOpenFile, ProcessSocket } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const K = qk.processes;

/** The whole list every 5 s (the page filters, sorts and pages it in the browser). */
export const useProcesses = (live: boolean) => useQuery({ queryKey: K.list, queryFn: () => api<ProcessList>('/server/processes'), refetchInterval: live ? 5_000 : false });
export const useProcessDetail = (pid: number | null) =>
  useQuery({ queryKey: K.detail(pid ?? 0), queryFn: () => api<ProcessDetail>(`/server/processes/${pid}`), enabled: pid != null, refetchInterval: 5_000, placeholderData: keepPreviousData, retry: false });
export const useProcessEnv = (pid: number | null, on: boolean) => useQuery({ queryKey: K.env(pid ?? 0), queryFn: () => api<ProcessEnvVar[]>(`/server/processes/${pid}/env`), enabled: pid != null && on, retry: false });
export const useProcessFiles = (pid: number | null, on: boolean) => useQuery({ queryKey: K.files(pid ?? 0), queryFn: () => api<ProcessOpenFile[]>(`/server/processes/${pid}/files`), enabled: pid != null && on, retry: false });
export const useProcessSockets = (pid: number | null, on: boolean) => useQuery({ queryKey: K.sockets(pid ?? 0), queryFn: () => api<ProcessSocket[]>(`/server/processes/${pid}/sockets`), enabled: pid != null && on, retry: false });
