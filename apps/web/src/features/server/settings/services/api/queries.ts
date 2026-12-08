'use client';

import type { HostServiceDetail, ServicesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const q = encodeURIComponent;

export const useServices = () => useQuery({ queryKey: qk.hostServices.overview, queryFn: () => api<ServicesOverview>('/server/services'), refetchInterval: 15_000 });
export const useServiceDetail = (name: string | null) => useQuery({ queryKey: qk.hostServices.detail(name ?? ''), queryFn: () => api<HostServiceDetail>(`/server/services/detail?name=${q(name!)}`), enabled: !!name, refetchInterval: 15_000 });
export const useServiceLogs = (name: string | null, lines = 200) => useQuery({ queryKey: qk.hostServices.logs(name ?? '', lines), queryFn: () => api<{ lines: string[]; source: string }>(`/server/services/logs?name=${q(name!)}&lines=${lines}`), enabled: !!name, refetchInterval: 10_000 });
export const useServiceOverride = (name: string | null, enabled = true) => useQuery({ queryKey: qk.hostServices.override(name ?? ''), queryFn: () => api<{ path: string; text: string }>(`/server/services/override?name=${q(name!)}`), enabled: !!name && enabled });
