'use client';

import type { AutomationImportResult, AutomationLanguage } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useImportAutomations() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { format: 'auto' | 'json' | 'cron' | 'script'; filename?: string; text: string; language?: AutomationLanguage }) =>
      withStepUp(() =>
        api<AutomationImportResult>('/server/automations/import', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
