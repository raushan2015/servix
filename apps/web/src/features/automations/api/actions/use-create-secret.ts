'use client';

import type { AutomationSecretMeta } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useCreateSecret() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; description: string; value: string; scope: 'global' | 'automation'; automationId?: string | null }) =>
      withStepUp(() =>
        api<AutomationSecretMeta>('/server/automations/secrets', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => invalidateAutomations(qc),
  });
}
