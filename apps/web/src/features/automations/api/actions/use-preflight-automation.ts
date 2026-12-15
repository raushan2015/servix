// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationLanguage, AutomationPolicy, AutomationPreflightResult, AutomationTrigger } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

export function usePreflightAutomation() {
  return useScopedMutation<
    {
      id: string;
      payload?: { language?: AutomationLanguage; source?: string; trigger?: AutomationTrigger; policy?: AutomationPolicy };
    },
    AutomationPreflightResult
  >(
    (serverId, { id, payload }) =>
      serverAwareApi<AutomationPreflightResult>(serverId, `/server/automations/${encodeURIComponent(id)}/preflight`, {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
        targetResource: id,
        remoteActionLabel: `Preflight automation ${id}`,
      }),
    () => undefined,
  );
}
