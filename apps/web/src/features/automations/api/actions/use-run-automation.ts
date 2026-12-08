'use client';

import type { AutomationRunStarted } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useRunAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId?: string }) => {
      const idempotencyKey = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      return withStepUp(() =>
        api<AutomationRunStarted>(`/server/automations/${encodeURIComponent(id)}/run`, {
          method: 'POST',
          body: JSON.stringify({ idempotencyKey, versionId }),
        }),
      );
    },
    onSuccess: () => invalidateAutomations(qc),
  });
}
