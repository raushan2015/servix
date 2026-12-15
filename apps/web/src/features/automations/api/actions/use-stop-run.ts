// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationStopResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useStopRun() {
  return useScopedMutation<string, AutomationStopResult>(
    (serverId, runId) =>
      withStepUp(() =>
        serverAwareApi<AutomationStopResult>(serverId, `/server/automations/runs/${encodeURIComponent(runId)}/stop`, {
          method: 'POST',
          body: JSON.stringify({}),
          targetResource: runId,
          remoteActionLabel: `Stop automation run ${runId}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
