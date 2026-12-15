// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useDeleteSecret() {
  return useScopedMutation<string, { ok: true }>(
    (serverId, secretId) =>
      withStepUp(() =>
        serverAwareApi<{ ok: true }>(serverId, `/server/automations/secrets/${encodeURIComponent(secretId)}`, {
          method: 'DELETE',
          targetResource: secretId,
          remoteActionLabel: `Delete automation secret ${secretId}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
