'use client';

import type { ServiceDetail, ServiceItem, SystemEventItem, SystemResources, SystemsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';

export const useSystemsOverview = () => useQuery({ queryKey: qk.systemsOverview, queryFn: () => api<SystemsOverview>('/systems/overview'), refetchInterval: LIVE });

export const useServices = () => useQuery({ queryKey: qk.services, queryFn: () => api<ServiceItem[]>('/systems/services'), refetchInterval: LIVE });

export const useService = (key: string | undefined) =>
  useQuery({ queryKey: qk.service(key ?? ''), queryFn: () => api<ServiceDetail>(`/systems/services/${key}`), enabled: !!key, refetchInterval: LIVE });

/** Host gauges refresh faster than the rest (the API samples every 5 s). */
export const useResources = () => useQuery({ queryKey: qk.resources, queryFn: () => api<SystemResources>('/systems/resources'), refetchInterval: 10_000 });

export const useSystemEvents = (limit: number) =>
  useQuery({ queryKey: qk.systemEvents(limit), queryFn: () => api<SystemEventItem[]>(`/systems/events?limit=${limit}`), refetchInterval: LIVE });
