// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSummary } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useToggleAutomation() {
  return useScopedMutation<{ id: string; enabled: boolean }, AutomationSummary>(
    (serverId, { id, enabled }) =>
      withStepUp(() =>
        serverAwareApi<AutomationSummary>(serverId, `/server/automations/${encodeURIComponent(id)}/enable`, {
          method: 'POST',
          body: JSON.stringify({ enabled }),
          targetResource: id,
          remoteActionLabel: enabled ? `Enable automation ${id}` : `Disable automation ${id}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
