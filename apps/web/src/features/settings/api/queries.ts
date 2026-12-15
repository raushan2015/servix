// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AuditLogRow, CompanyProfile, DatabaseCopies, GeneralSettings, MemberRow, Page, PanelAddressSettings, ServerEmailSettings, SettingsActivityRow, SettingsOverview } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { LIVE, qk, qs } from '@/lib/query-keys';

export const useSettingsOverview = () => useQuery({ queryKey: qk.settingsOverview, queryFn: () => api<SettingsOverview>('/settings/overview'), refetchInterval: LIVE });
export const useSettingsActivity = (limit: number) =>
  useQuery({ queryKey: qk.settingsActivity(limit), queryFn: () => api<SettingsActivityRow[]>(`/settings/activity?limit=${limit}`), refetchInterval: LIVE });
export const useCompany = () => useQuery({ queryKey: qk.company, queryFn: () => api<CompanyProfile>('/settings/company') });
export const useGeneralSettings = () => useQuery({ queryKey: qk.generalSettings, queryFn: () => api<GeneralSettings>('/settings/general') });
export const useMembers = () => useQuery({ queryKey: qk.members, queryFn: () => api<MemberRow[]>('/settings/members') });
export const useAuditLogs = (q: { action?: string; cursor?: string }) =>
  useQuery({ queryKey: qk.auditLogs(q), queryFn: () => api<Page<AuditLogRow>>(`/settings/audit-logs${qs({ limit: 25, ...q })}`), placeholderData: keepPreviousData });

// Settings of the whole install. Only the organization that owns the server may read them (403 otherwise): not asked again.
export const useServerEmail = () => useQuery({ queryKey: qk.serverEmail, queryFn: () => api<ServerEmailSettings>('/settings/server/email'), retry: false });
export const usePanelAddress = () => useQuery({ queryKey: qk.panelAddress, queryFn: () => api<PanelAddressSettings>('/settings/server/address'), retry: false });
/** The whole copies of the panel's database on the server; asked again every few seconds while one is being made. */
export const useDatabaseCopies = () =>
  useQuery({ queryKey: qk.databaseCopies, queryFn: () => api<DatabaseCopies>('/settings/server/database/copies'), retry: false, refetchInterval: (q) => (q.state.data?.running ? 3000 : false) });
