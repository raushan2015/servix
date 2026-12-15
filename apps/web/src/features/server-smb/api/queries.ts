// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbAccessSummary, SmbActivity, SmbConnection, SmbGlobalSettings, SmbGroup, SmbShare, SmbStorage, SmbSummary, SmbUser } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

const K = qk.smb;

export const useSmbSummary = () => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.summary), queryFn: () => api<SmbSummary>('/server/smb'), enabled: can('smb:read'), refetchInterval: 10_000 });
};

/** Everything below needs Samba installed; `on` is summary.service.installed. */
export const useSmbShares = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.shares), queryFn: () => api<SmbShare[]>('/server/smb/shares'), enabled: can('smb:read') && on, refetchInterval: 15_000 });
};
export const useSmbConnections = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.connections), queryFn: () => api<SmbConnection[]>('/server/smb/connections'), enabled: can('smb:read') && on, refetchInterval: 10_000 });
};
export const useSmbUsers = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.users), queryFn: () => api<SmbUser[]>('/server/smb/users'), enabled: can('smb:read') && on });
};
export const useSmbGroups = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.groups), queryFn: () => api<SmbGroup[]>('/server/smb/groups'), enabled: can('smb:read') && on });
};
export const useSmbActivity = (on: boolean, limit = 20) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.activity(limit)), queryFn: () => api<SmbActivity[]>(`/server/smb/activity?limit=${limit}`), enabled: can('smb:read') && on, refetchInterval: 15_000 });
};
export const useSmbLogs = (on: boolean, tail = 300) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.logs(tail)), queryFn: () => api<{ lines: string[] }>(`/server/smb/logs?tail=${tail}`), enabled: can('smb:read') && on, refetchInterval: 15_000 });
};
export const useSmbSettings = (on: boolean) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.settings), queryFn: () => api<SmbGlobalSettings>('/server/smb/settings'), enabled: can('smb:read') && on });
};
export const useShareAccess = (name: string | null) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.access(name ?? '')), queryFn: () => api<SmbAccessSummary[]>(`/server/smb/shares/${encodeURIComponent(name!)}/access`), enabled: can('smb:read') && !!name, placeholderData: keepPreviousData });
};
export const useShareStorage = (name: string | null) => {
  const { api, key, can } = useServerApi();
  return useQuery({ queryKey: key(K.storage(name ?? '')), queryFn: () => api<SmbStorage>(`/server/smb/shares/${encodeURIComponent(name!)}/storage`), enabled: can('smb:read') && !!name, placeholderData: keepPreviousData, refetchInterval: 60_000 });
};
