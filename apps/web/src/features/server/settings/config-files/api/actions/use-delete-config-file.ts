// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Delete a file under /etc (a copy stays in History). */
export function useDeleteConfigFile() {
  return useScopedMutation<{ path: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/config-files/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Delete config file ${input.path}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
