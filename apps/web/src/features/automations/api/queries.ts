'use client';

import type {
  AutomationCapabilities,
  AutomationDetail,
  AutomationLogChunk,
  AutomationRunsPage,
  AutomationSecretMeta,
  AutomationsOverview,
  AutomationTemplate,
  AutomationVersion,
  SystemCronJob,
} from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk, qs } from '@/lib/query-keys';

export function useAutomations(filters: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: qk.automation.list(filters),
    queryFn: () => api<AutomationsOverview>(`/server/automations${qs(filters)}`),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
  });
}

export function useAutomationDetail(id: string | null) {
  return useQuery({
    queryKey: qk.automation.detail(id ?? ''),
    queryFn: () => api<AutomationDetail>(`/server/automations/${encodeURIComponent(id!)}`),
    enabled: Boolean(id),
    refetchInterval: 15_000,
  });
}

export function useAutomationRuns(filters: { automationId?: string; status?: string; limit?: number; cursor?: string } = {}, enabled = true) {
  return useQuery({
    queryKey: qk.automation.runs(filters),
    queryFn: () => {
      const { automationId, ...rest } = filters;
      const base = automationId ? `/server/automations/${encodeURIComponent(automationId)}/runs` : '/server/automations/runs';
      return api<AutomationRunsPage>(`${base}${qs(rest)}`);
    },
    enabled,
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
  });
}

export function useAutomationVersions(id: string | null) {
  return useQuery({
    queryKey: qk.automation.versions(id ?? ''),
    queryFn: () => api<AutomationVersion[]>(`/server/automations/${encodeURIComponent(id!)}/versions`),
    enabled: Boolean(id),
  });
}

export function useAutomationCapabilities() {
  return useQuery({
    queryKey: qk.automation.capabilities,
    queryFn: () => api<AutomationCapabilities>('/server/automations/capabilities'),
    staleTime: 60_000,
  });
}

export function useSystemJobs(enabled = true) {
  return useQuery({
    queryKey: qk.automation.systemJobs,
    queryFn: () => api<SystemCronJob[]>('/server/automations/system-jobs'),
    enabled,
    staleTime: 30_000,
  });
}

export function useAutomationTemplates(enabled = true) {
  return useQuery({
    queryKey: qk.automation.templates,
    queryFn: () => api<AutomationTemplate[]>('/server/automations/templates'),
    enabled,
    staleTime: 300_000,
  });
}

export function useAutomationSecrets(enabled = true) {
  return useQuery({
    queryKey: qk.automation.secrets,
    queryFn: () => api<AutomationSecretMeta[]>('/server/automations/secrets'),
    enabled,
    staleTime: 30_000,
  });
}

export function fetchAutomationLogChunk(runId: string, automationId?: string, offset = 0, limit = 65_536) {
  return api<AutomationLogChunk>(
    `/server/automations/runs/${encodeURIComponent(runId)}/log${qs({ automationId, offset, limit })}`,
  );
}
