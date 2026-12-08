'use client';

import type { AvailableKernel, BootloaderConfig, BootOrder, BootSummary, KernelInfo, KernelModule } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const K = qk.boot;

export const useBootSummary = () => useQuery({ queryKey: K.summary, queryFn: () => api<BootSummary>('/server/boot'), refetchInterval: 60_000 });
export const useKernelInfo = () => useQuery({ queryKey: K.kernel, queryFn: () => api<KernelInfo>('/server/boot/kernel'), refetchInterval: 60_000 });
export const useBootloader = () => useQuery({ queryKey: K.bootloader, queryFn: () => api<BootloaderConfig>('/server/boot/bootloader') });
export const useBootOrder = () => useQuery({ queryKey: K.order, queryFn: () => api<BootOrder>('/server/boot/order') });
export const useKernelModules = (on: boolean) => useQuery({ queryKey: K.modules, queryFn: () => api<KernelModule[]>('/server/boot/modules'), enabled: on });
export const useBootLog = (lines: number) => useQuery({ queryKey: K.logs(lines), queryFn: () => api<{ lines: string[]; source: string }>(`/server/boot/logs?lines=${lines}`) });
export const useKernelConfig = (version: string | null) =>
  useQuery({ queryKey: K.kernelConfig(version ?? ''), queryFn: () => api<{ text: string; path: string }>(`/server/boot/kernel-config?version=${encodeURIComponent(version!)}`), enabled: !!version, staleTime: 300_000 });
export const useAvailableKernels = (on: boolean) => useQuery({ queryKey: K.available, queryFn: () => api<AvailableKernel[]>('/server/boot/available'), enabled: on, staleTime: 300_000 });
