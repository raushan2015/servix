'use client';

import type { AutomationStopResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useStopRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) =>
      withStepUp(() =>
        api<AutomationStopResult>(`/server/automations/runs/${encodeURIComponent(runId)}/stop`, {
          method: 'POST',
          body: JSON.stringify({}),
        }),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
