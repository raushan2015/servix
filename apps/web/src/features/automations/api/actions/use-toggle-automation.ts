'use client';

import type { AutomationSummary } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useToggleAutomation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      withStepUp(() =>
        api<AutomationSummary>(`/server/automations/${encodeURIComponent(id)}/enable`, {
          method: 'POST',
          body: JSON.stringify({ enabled }),
        }),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
