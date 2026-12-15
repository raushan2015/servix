// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSummary } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useRestoreVersion() {
  return useScopedMutation<{ id: string; versionId: string }, AutomationSummary>(
    (serverId, { id, versionId }) =>
      withStepUp(() =>
        serverAwareApi<AutomationSummary>(serverId, `/server/automations/${encodeURIComponent(id)}/restore`, {
          method: 'POST',
          body: JSON.stringify({ versionId }),
          targetResource: id,
          remoteActionLabel: `Restore automation ${id}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
