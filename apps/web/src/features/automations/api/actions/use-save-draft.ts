// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSummary } from '@servix/types';
import type { AutomationDraftInput } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useSaveDraft() {
  return useScopedMutation<{ id: string; patch: Partial<AutomationDraftInput> }, AutomationSummary>(
    (serverId, { id, patch }) =>
      withStepUp(() =>
        serverAwareApi<AutomationSummary>(serverId, `/server/automations/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
          targetResource: id,
          remoteActionLabel: `Save automation draft ${id}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
