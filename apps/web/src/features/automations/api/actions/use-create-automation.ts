'use client';

import type { AutomationSummary } from '@servix/types';
import type { AutomationDraftInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useCreateAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AutomationDraftInput) =>
      withStepUp(() => api<AutomationSummary>('/server/automations', { method: 'POST', body: JSON.stringify(body) })),
    onSuccess: () => invalidateAutomations(qc),
  });
}
