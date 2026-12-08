'use client';

import type { AutomationLanguage, AutomationPolicy, AutomationPreflightResult, AutomationTrigger } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function usePreflightAutomation() {
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload?: { language?: AutomationLanguage; source?: string; trigger?: AutomationTrigger; policy?: AutomationPolicy };
    }) =>
      api<AutomationPreflightResult>(`/server/automations/${encodeURIComponent(id)}/preflight`, {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }),
  });
}
