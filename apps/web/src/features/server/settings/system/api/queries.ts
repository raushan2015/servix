'use client';

import type { EnvironmentSettings, LocaleSettings, SystemInfo } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useSystemInfo = () => useQuery({ queryKey: qk.system.info, queryFn: () => api<SystemInfo>('/server/system'), refetchInterval: 60_000 });
export const useLocaleSettings = () => useQuery({ queryKey: qk.system.locale, queryFn: () => api<LocaleSettings>('/server/system/locale') });
/** Owner only (values can be credentials). */
export const useEnvironment = (on: boolean) => useQuery({ queryKey: qk.system.environment, queryFn: () => api<EnvironmentSettings>('/server/system/environment'), enabled: on, retry: false });
