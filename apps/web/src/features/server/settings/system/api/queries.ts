// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { EnvironmentSettings, LocaleSettings, SystemInfo } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useSystemInfo = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.system.info), queryFn: () => api<SystemInfo>('/server/system'), refetchInterval: 60_000, enabled: !!activeId });
};

export const useLocaleSettings = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.system.locale), queryFn: () => api<LocaleSettings>('/server/system/locale'), enabled: !!activeId });
};

/** Owner only (values can be credentials). */
export const useEnvironment = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.system.environment), queryFn: () => api<EnvironmentSettings>('/server/system/environment'), enabled: !!activeId && on, retry: false });
};
