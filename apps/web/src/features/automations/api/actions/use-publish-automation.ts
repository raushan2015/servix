'use client';

import type { AutomationSummary, AutomationVersion } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function usePublishAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note, enableSchedule }: { id: string; note?: string; enableSchedule?: boolean }) =>
      withStepUp(() =>
        api<{ summary: AutomationSummary; version: AutomationVersion }>(
          `/server/automations/${encodeURIComponent(id)}/publish`,
          { method: 'POST', body: JSON.stringify({ note: note ?? '', enableSchedule }) },
        ),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
