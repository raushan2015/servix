import type { HostServiceDetail, ServicesOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const q = encodeURIComponent;

export const useHostServices = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).hostServices.overview,
    queryFn: () => serverApi<ServicesOverview>(serverId, '/server/services'),
    enabled: Boolean(serverId),
    refetchInterval: 15_000,
  });

export const useHostServiceDetail = (serverId: string, name: string | null) =>
  useQuery({
    queryKey: qk(serverId).hostServices.detail(name ?? ''),
    queryFn: () =>
      serverApi<HostServiceDetail>(serverId, `/server/services/detail?name=${q(name ?? '')}`),
    enabled: Boolean(serverId && name),
    refetchInterval: 15_000,
  });

export const useHostServiceLogs = (serverId: string, name: string | null, lines = 150) =>
  useQuery({
    queryKey: qk(serverId).hostServices.logs(name ?? '', lines),
    queryFn: () =>
      serverApi<{ lines: string[]; source: string }>(
        serverId,
        `/server/services/logs?name=${q(name ?? '')}&lines=${lines}`,
      ),
    enabled: Boolean(serverId && name),
    refetchInterval: 10_000,
  });
