'use client';

import type { HostTask, PackageInfo, PackagesOverview, RepoKey, UpgradablePackage } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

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

export const usePackagesOverview = () => useQuery({ queryKey: qk.packages.overview, queryFn: () => api<PackagesOverview>('/server/packages'), refetchInterval: LIVE });

export const useInstalledPackages = (on: boolean) => useQuery({ queryKey: qk.packages.installed, queryFn: () => api<{ name: string; version: string }[]>('/server/packages/installed'), enabled: on, staleTime: 30_000 });
export const useUpgradablePackages = (on: boolean) => useQuery({ queryKey: qk.packages.upgradable, queryFn: () => api<UpgradablePackage[]>('/server/packages/upgradable'), enabled: on, staleTime: 30_000 });
export const usePackageSearch = (q: string) => useQuery({ queryKey: qk.packages.search(q), queryFn: () => api<PackageInfo[]>(`/server/packages/search?q=${encodeURIComponent(q)}`), enabled: q.length >= 2, staleTime: 60_000, retry: false });
export const usePackageChangelog = (name: string | null) => useQuery({ queryKey: qk.packages.changelog(name ?? ''), queryFn: () => api<{ text: string }>(`/server/packages/changelog?name=${encodeURIComponent(name!)}`), enabled: !!name, staleTime: 300_000, retry: false });
export const useRepoKeys = (on: boolean) => useQuery({ queryKey: qk.packages.keys, queryFn: () => api<RepoKey[]>('/server/packages/keys'), enabled: on });
