// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSummary, AutomationVersion } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function usePublishAutomation() {
  return useScopedMutation<
    { id: string; note?: string; enableSchedule?: boolean },
    { summary: AutomationSummary; version: AutomationVersion }
  >(
    (serverId, { id, note, enableSchedule }) =>
      withStepUp(() =>
        serverAwareApi<{ summary: AutomationSummary; version: AutomationVersion }>(
          serverId,
          `/server/automations/${encodeURIComponent(id)}/publish`,
          {
            method: 'POST',
            body: JSON.stringify({ note: note ?? '', enableSchedule }),
            targetResource: id,
            remoteActionLabel: `Publish automation ${id}`,
          },
        ),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
