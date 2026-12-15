// Author: RAUSHAN KUMAR CHAUDHARY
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
import { useQuery } from '@tanstack/react-query';
import { qk, qs } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useServerApi } from '@/lib/use-server-api';

export function useAutomations(filters: Record<string, unknown> = {}) {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.list(filters)),
    queryFn: () => api<AutomationsOverview>(`/server/automations${qs(filters)}`),
    refetchInterval: 15_000,
  });
}

export function useAutomationDetail(id: string | null) {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.detail(id ?? '')),
    queryFn: () => api<AutomationDetail>(`/server/automations/${encodeURIComponent(id!)}`),
    enabled: Boolean(id),
    refetchInterval: 15_000,
  });
}

export function useAutomationRuns(filters: { automationId?: string; status?: string; limit?: number; cursor?: string } = {}, enabled = true) {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.runs(filters)),
    queryFn: () => {
      const { automationId, ...rest } = filters;
      const base = automationId ? `/server/automations/${encodeURIComponent(automationId)}/runs` : '/server/automations/runs';
      return api<AutomationRunsPage>(`${base}${qs(rest)}`);
    },
    enabled,
    refetchInterval: 5_000,
  });
}

export function useAutomationVersions(id: string | null) {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.versions(id ?? '')),
    queryFn: () => api<AutomationVersion[]>(`/server/automations/${encodeURIComponent(id!)}/versions`),
    enabled: Boolean(id),
  });
}

export function useAutomationCapabilities() {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.capabilities),
    queryFn: () => api<AutomationCapabilities>('/server/automations/capabilities'),
    staleTime: 60_000,
  });
}

export function useSystemJobs(enabled = true) {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.systemJobs),
    queryFn: () => api<SystemCronJob[]>('/server/automations/system-jobs'),
    enabled,
    staleTime: 30_000,
  });
}

export function useAutomationTemplates(enabled = true) {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.templates),
    queryFn: () => api<AutomationTemplate[]>('/server/automations/templates'),
    enabled,
    staleTime: 300_000,
  });
}

export function useAutomationSecrets(enabled = true) {
  const { key, api, can } = useServerApi();
  return useQuery({
    queryKey: key(qk.automation.secrets),
    queryFn: () => api<AutomationSecretMeta[]>('/server/automations/secrets'),
    enabled: enabled && can('automation:manage'),
    staleTime: 30_000,
  });
}

export function fetchAutomationLogChunk(runId: string, automationId?: string, offset = 0, limit = 65_536, serverId = 'local') {
  return serverAwareApi<AutomationLogChunk>(
    serverId,
    `/server/automations/runs/${encodeURIComponent(runId)}/log${qs({ automationId, offset, limit })}`,
  );
}
