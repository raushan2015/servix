// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AvailableKernel, BootloaderConfig, BootOrder, BootSummary, KernelInfo, KernelModule } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

const K = qk.boot;

export const useBootSummary = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.summary), queryFn: () => api<BootSummary>('/server/boot'), refetchInterval: 60_000, enabled: !!activeId });
};

export const useKernelInfo = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.kernel), queryFn: () => api<KernelInfo>('/server/boot/kernel'), refetchInterval: 60_000, enabled: !!activeId });
};

export const useBootloader = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.bootloader), queryFn: () => api<BootloaderConfig>('/server/boot/bootloader'), enabled: !!activeId });
};

export const useBootOrder = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.order), queryFn: () => api<BootOrder>('/server/boot/order'), enabled: !!activeId });
};

export const useKernelModules = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.modules), queryFn: () => api<KernelModule[]>('/server/boot/modules'), enabled: !!activeId && on });
};

export const useBootLog = (lines: number) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.logs(lines)), queryFn: () => api<{ lines: string[]; source: string }>(`/server/boot/logs?lines=${lines}`), enabled: !!activeId });
};

export const useKernelConfig = (version: string | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(K.kernelConfig(version ?? '')),
    queryFn: () => api<{ text: string; path: string }>(`/server/boot/kernel-config?version=${encodeURIComponent(version!)}`),
    enabled: !!activeId && !!version,
    staleTime: 300_000,
  });
};

export const useAvailableKernels = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(K.available), queryFn: () => api<AvailableKernel[]>('/server/boot/available'), enabled: !!activeId && on, staleTime: 300_000 });
};
