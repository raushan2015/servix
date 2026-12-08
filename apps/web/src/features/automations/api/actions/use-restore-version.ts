'use client';

import type { AutomationSummary } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useRestoreVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, versionId }: { id: string; versionId: string }) =>
      withStepUp(() =>
        api<AutomationSummary>(`/server/automations/${encodeURIComponent(id)}/restore`, {
          method: 'POST',
          body: JSON.stringify({ versionId }),
        }),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
