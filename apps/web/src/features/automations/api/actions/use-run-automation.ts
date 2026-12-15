// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationRunStarted } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useRunAutomation() {
  return useScopedMutation<{ id: string; versionId?: string }, AutomationRunStarted>(
    (serverId, { id, versionId }) => {
      const idempotencyKey = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      return withStepUp(() =>
        serverAwareApi<AutomationRunStarted>(serverId, `/server/automations/${encodeURIComponent(id)}/run`, {
          method: 'POST',
          body: JSON.stringify({ idempotencyKey, versionId }),
          targetResource: id,
          remoteActionLabel: `Run automation ${id}`,
        }),
      );
    },
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
