// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSummary } from '@servix/types';
import type { AutomationDraftInput } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useCreateAutomation() {
  return useScopedMutation<AutomationDraftInput, AutomationSummary>(
    (serverId, body) =>
      withStepUp(() =>
        serverAwareApi<AutomationSummary>(serverId, '/server/automations', {
          method: 'POST',
          body: JSON.stringify(body),
          targetResource: body.name,
          remoteActionLabel: `Create automation ${body.name}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
