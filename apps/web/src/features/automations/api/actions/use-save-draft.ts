'use client';

import type { AutomationSummary } from '@servix/types';
import type { AutomationDraftInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useSaveDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<AutomationDraftInput> }) =>
      withStepUp(() =>
        api<AutomationSummary>(`/server/automations/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
