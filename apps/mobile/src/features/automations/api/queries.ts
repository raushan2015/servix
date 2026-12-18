// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AutomationCategory,
  AutomationDetail,
  AutomationLanguage,
  AutomationRunStarted,
  AutomationRunsPage,
  AutomationSummary,
  AutomationTemplate,
  AutomationTrigger,
  AutomationVersion,
  AutomationsOverview,
} from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import { LIVE, qk } from '@/lib/query-keys';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useAutomationsOverview(serverId: string) {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).automations.overview,
    queryFn: () => api<AutomationsOverview>('/server/automations'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });
}

export function useAutomationTemplates(serverId: string) {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).automations.templates,
    queryFn: () => api<AutomationTemplate[]>('/server/automations/templates'),
    enabled: Boolean(serverId),
  });
}

export function useAutomationRuns(serverId: string) {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).automations.runs,
    queryFn: () => api<AutomationRunsPage>('/server/automations/runs?limit=15'),
    enabled: Boolean(serverId),
  });
}

export function fetchAutomationDetail(
  serverId: string,
  id: string,
  peerId: string | null = null,
): Promise<AutomationDetail> {
  return peerAwareServerApi<AutomationDetail>(
    serverId,
    peerId,
    `/server/automations/${encodeURIComponent(id)}`,
  );
}

export interface SaveAutomationInput {
  id?: string;
  name: string;
  description: string;
  category: AutomationCategory;
  language: AutomationLanguage;
  source: string;
  trigger: AutomationTrigger;
  tags?: string[];
  runAs?: string;
  publish?: boolean;
  note?: string;
  onStage?: (stage: 'saving' | 'publishing') => void;
}

export class AutomationPublishError extends Error {
  constructor(
    message: string,
    public readonly draftId: string,
  ) {
    super(message);
    this.name = 'AutomationPublishError';
  }
}

export function useSaveAutomation(serverId: string) {
  const { scopeId, api, invalidate } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: async (input: SaveAutomationInput) => {
      const payload: Record<string, unknown> = {
        name: input.name,
        description: input.description,
        category: input.category,
        language: input.language,
        source: input.source,
        trigger: input.trigger,
        tags: input.tags,
      };
      if (input.runAs) {
        payload.policy = { runAs: input.runAs };
      }
      if (input.note) {
        payload.note = input.note;
      }

      input.onStage?.('saving');
      const saved = input.id
        ? await api<AutomationSummary>(`/server/automations/${encodeURIComponent(input.id)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
            requiresStepUp: true,
            targetResource: input.id,
            remoteActionLabel: `Update automation ${input.name}`,
          })
        : await api<AutomationSummary>('/server/automations', {
            method: 'POST',
            body: JSON.stringify(payload),
            requiresStepUp: true,
            targetResource: input.name,
            remoteActionLabel: `Create automation ${input.name}`,
          });

      if (input.publish !== false) {
        input.onStage?.('publishing');
        try {
          const pub = await api<{ summary: AutomationSummary; version: AutomationVersion }>(
            `/server/automations/${encodeURIComponent(saved.id)}/publish`,
            {
              method: 'POST',
              body: JSON.stringify({
                note: input.note ?? '',
                enableSchedule: input.trigger.enabled,
              }),
              requiresStepUp: true,
              targetResource: saved.id,
              remoteActionLabel: `Publish automation ${input.name}`,
            },
          );
          return pub.summary;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to publish automation';
          throw new AutomationPublishError(msg, saved.id);
        }
      }

      return saved;
    },
    onSettled: () => {
      void invalidate(qk(scopeId).automations.all);
    },
  });
}

export function usePublishAutomation(serverId: string) {
  const { scopeId, api, invalidate } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: { id: string; enableSchedule?: boolean; note?: string }) =>
      api<{ summary: AutomationSummary; version: AutomationVersion }>(
        `/server/automations/${encodeURIComponent(body.id)}/publish`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: body.note ?? '',
            ...(body.enableSchedule !== undefined ? { enableSchedule: body.enableSchedule } : {}),
          }),
          requiresStepUp: true,
          targetResource: body.id,
          remoteActionLabel: `Publish automation ${body.id}`,
        },
      ),
    onSuccess: () => {
      void invalidate(qk(scopeId).automations.all);
    },
  });
}

export function useRunAutomation(serverId: string) {
  const { scopeId, api, invalidate } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (id: string) =>
      api<AutomationRunStarted>(`/server/automations/${encodeURIComponent(id)}/run`, {
        method: 'POST',
        body: JSON.stringify({}),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: `Run automation ${id}`,
      }),
    onSuccess: () => {
      void invalidate(qk(scopeId).automations.all);
    },
  });
}

export function useToggleAutomation(serverId: string) {
  const { scopeId, api, invalidate } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: { id: string; enabled: boolean }) =>
      api<AutomationSummary>(`/server/automations/${encodeURIComponent(body.id)}/enable`, {
        method: 'POST',
        body: JSON.stringify({ enabled: body.enabled }),
        requiresStepUp: true,
        targetResource: body.id,
        remoteActionLabel: body.enabled
          ? `Enable automation ${body.id}`
          : `Disable automation ${body.id}`,
      }),
    onSuccess: () => {
      void invalidate(qk(scopeId).automations.all);
    },
  });
}

export function useDeleteAutomation(serverId: string) {
  const { scopeId, api, invalidate } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (id: string) =>
      api<{ ok: true }>(`/server/automations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: `Delete automation ${id}`,
      }),
    onSuccess: () => {
      void invalidate(qk(scopeId).automations.all);
    },
  });
}
