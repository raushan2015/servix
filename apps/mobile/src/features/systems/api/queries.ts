import type {
  ServiceDetail,
  ServiceItem,
  SystemEventItem,
  SystemResources,
  SystemsOverview,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';

export const useSystemsOverview = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).systems.overview,
    queryFn: () => serverApi<SystemsOverview>(serverId, '/systems/overview'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });

export const useSystemsServices = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).systems.services,
    queryFn: () => serverApi<ServiceItem[]>(serverId, '/systems/services'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });

export const useSystemsService = (serverId: string, key: string | null) =>
  useQuery({
    queryKey: qk(serverId).systems.service(key ?? ''),
    queryFn: () => serverApi<ServiceDetail>(serverId, `/systems/services/${key}`),
    enabled: Boolean(serverId && key),
    refetchInterval: LIVE,
  });

export const useSystemResources = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).systems.resources,
    queryFn: () => serverApi<SystemResources>(serverId, '/systems/resources'),
    enabled: Boolean(serverId),
    refetchInterval: 10_000,
  });

export const useSystemEvents = (serverId: string, limit = 15) =>
  useQuery({
    queryKey: qk(serverId).systems.events(limit),
    queryFn: () => serverApi<SystemEventItem[]>(serverId, `/systems/events?limit=${limit}`),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });
