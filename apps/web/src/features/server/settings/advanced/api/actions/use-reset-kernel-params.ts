// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { ADVANCED_KEY } from '../queries';

/** Drop every persisted value and reload the distribution's defaults. */
export function useResetKernelParams() {
  return useScopedMutation<Record<string, never>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/settings/advanced/reset', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'sysctl',
        remoteActionLabel: 'Reset all kernel parameters',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [ADVANCED_KEY, ['activity']]),
  );
}
