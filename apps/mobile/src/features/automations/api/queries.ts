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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';

export function useAutomationsOverview(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).automations.overview,
    queryFn: () => serverApi<AutomationsOverview>(serverId, '/server/automations'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });
}

export function useAutomationTemplates(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).automations.templates,
    queryFn: () =>
      serverApi<AutomationTemplate[]>(serverId, '/server/automations/templates'),
    enabled: Boolean(serverId),
  });
}

export function useAutomationRuns(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).automations.runs,
    queryFn: () =>
      serverApi<AutomationRunsPage>(serverId, '/server/automations/runs?limit=15'),
    enabled: Boolean(serverId),
  });
}

export function fetchAutomationDetail(serverId: string, id: string): Promise<AutomationDetail> {
  return serverApi<AutomationDetail>(
    serverId,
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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveAutomationInput) => {
      const payload: Record<string, unknown> = {
        name: input.name,
        description: input.description,
        category: input.category,
        language: input.language,
        source: input.source,
        trigger: input.trigger,
      };
      if (input.runAs) {
        payload.policy = { runAs: input.runAs };
      }
      if (input.note) {
        payload.note = input.note;
      }

      input.onStage?.('saving');
      const saved = input.id
        ? await serverApi<AutomationSummary>(
            serverId,
            `/server/automations/${encodeURIComponent(input.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload),
            },
          )
        : await serverApi<AutomationSummary>(serverId, '/server/automations', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (input.publish !== false) {
        input.onStage?.('publishing');
        try {
          const pub = await serverApi<{ summary: AutomationSummary; version: AutomationVersion }>(
            serverId,
            `/server/automations/${encodeURIComponent(saved.id)}/publish`,
            {
              method: 'POST',
              body: JSON.stringify({
                note: input.note ?? '',
                enableSchedule: input.trigger.enabled,
              }),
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
      void qc.invalidateQueries({ queryKey: qk(serverId).automations.all });
    },
  });
}

export function usePublishAutomation(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { id: string; enableSchedule?: boolean; note?: string }) =>
      serverApi<{ summary: AutomationSummary; version: AutomationVersion }>(
        serverId,
        `/server/automations/${encodeURIComponent(body.id)}/publish`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: body.note ?? '',
            ...(body.enableSchedule !== undefined ? { enableSchedule: body.enableSchedule } : {}),
          }),
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).automations.all });
    },
  });
}

export function useRunAutomation(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<AutomationRunStarted>(
        serverId,
        `/server/automations/${encodeURIComponent(id)}/run`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).automations.all });
    },
  });
}

export function useToggleAutomation(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { id: string; enabled: boolean }) =>
      serverApi<AutomationSummary>(
        serverId,
        `/server/automations/${encodeURIComponent(body.id)}/enable`,
        {
          method: 'POST',
          body: JSON.stringify({ enabled: body.enabled }),
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).automations.all });
    },
  });
}

export function useDeleteAutomation(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<{ ok: true }>(
        serverId,
        `/server/automations/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).automations.all });
    },
  });
}
