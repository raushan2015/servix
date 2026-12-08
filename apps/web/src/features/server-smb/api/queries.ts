'use client';

import type { SmbAccessSummary, SmbActivity, SmbConnection, SmbGlobalSettings, SmbGroup, SmbShare, SmbStorage, SmbSummary, SmbUser } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const K = qk.smb;

export const useSmbSummary = () => useQuery({ queryKey: K.summary, queryFn: () => api<SmbSummary>('/server/smb'), refetchInterval: 10_000 });

/** Everything below needs Samba installed; `on` is summary.service.installed. */
export const useSmbShares = (on: boolean) => useQuery({ queryKey: K.shares, queryFn: () => api<SmbShare[]>('/server/smb/shares'), enabled: on, refetchInterval: 15_000 });
export const useSmbConnections = (on: boolean) => useQuery({ queryKey: K.connections, queryFn: () => api<SmbConnection[]>('/server/smb/connections'), enabled: on, refetchInterval: 10_000 });
export const useSmbUsers = (on: boolean) => useQuery({ queryKey: K.users, queryFn: () => api<SmbUser[]>('/server/smb/users'), enabled: on });
export const useSmbGroups = (on: boolean) => useQuery({ queryKey: K.groups, queryFn: () => api<SmbGroup[]>('/server/smb/groups'), enabled: on });
export const useSmbActivity = (on: boolean, limit = 20) => useQuery({ queryKey: K.activity(limit), queryFn: () => api<SmbActivity[]>(`/server/smb/activity?limit=${limit}`), enabled: on, refetchInterval: 15_000 });
export const useSmbLogs = (on: boolean, tail = 300) => useQuery({ queryKey: K.logs(tail), queryFn: () => api<{ lines: string[] }>(`/server/smb/logs?tail=${tail}`), enabled: on, refetchInterval: 15_000 });
export const useSmbSettings = (on: boolean) => useQuery({ queryKey: K.settings, queryFn: () => api<SmbGlobalSettings>('/server/smb/settings'), enabled: on });
export const useShareAccess = (name: string | null) =>
  useQuery({ queryKey: K.access(name ?? ''), queryFn: () => api<SmbAccessSummary[]>(`/server/smb/shares/${encodeURIComponent(name!)}/access`), enabled: !!name, placeholderData: keepPreviousData });
export const useShareStorage = (name: string | null) =>
  useQuery({ queryKey: K.storage(name ?? ''), queryFn: () => api<SmbStorage>(`/server/smb/shares/${encodeURIComponent(name!)}/storage`), enabled: !!name, placeholderData: keepPreviousData, refetchInterval: 60_000 });
