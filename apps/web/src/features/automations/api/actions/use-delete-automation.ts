// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useDeleteAutomation() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, id) =>
      withStepUp(() =>
        serverAwareApi<{ ok: true }>(serverId, `/server/automations/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          targetResource: id,
          remoteActionLabel: `Delete automation ${id}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
