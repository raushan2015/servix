// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask, PackageInfo, PackagesOverview, RepoKey, UpgradablePackage } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { LIVE, qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useServerApi } from '@/lib/use-server-api';

/** A background host task, polled every 2 s while it runs. */
export const useHostTask = (id: string | null) => {
  const { activeId } = useActiveServer();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.hostTask(id ?? '')),
    queryFn: () => serverAwareApi<HostTask>(activeId, `/server/tasks/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.state === 'running' || !q.state.data ? 2_000 : false),
  });
};

export const usePackagesOverview = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.packages.overview), queryFn: () => api<PackagesOverview>('/server/packages'), refetchInterval: LIVE, enabled: !!activeId });
};

export const useInstalledPackages = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.packages.installed), queryFn: () => api<{ name: string; version: string }[]>('/server/packages/installed'), enabled: !!activeId && on, staleTime: 30_000 });
};

export const useUpgradablePackages = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.packages.upgradable), queryFn: () => api<UpgradablePackage[]>('/server/packages/upgradable'), enabled: !!activeId && on, staleTime: 30_000 });
};

export const usePackageSearch = (q: string) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.packages.search(q)), queryFn: () => api<PackageInfo[]>(`/server/packages/search?q=${encodeURIComponent(q)}`), enabled: !!activeId && q.length >= 2, staleTime: 60_000, retry: false });
};

export const usePackageChangelog = (name: string | null) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.packages.changelog(name ?? '')), queryFn: () => api<{ text: string }>(`/server/packages/changelog?name=${encodeURIComponent(name!)}`), enabled: !!activeId && !!name, staleTime: 300_000, retry: false });
};

export const useRepoKeys = (on: boolean) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({ queryKey: key(qk.packages.keys), queryFn: () => api<RepoKey[]>('/server/packages/keys'), enabled: !!activeId && on });
};
