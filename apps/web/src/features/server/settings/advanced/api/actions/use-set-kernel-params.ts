// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { ADVANCED_KEY } from '../queries';

/** Apply kernel parameters now and keep them across reboots. */
export function useSetKernelParams() {
  return useScopedMutation<{ changes: Record<string, string> }, { ok: true; applied: string[] }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; applied: string[] }>(serverId, '/server/settings/advanced/params', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: Object.keys(input.changes).join(', '),
        remoteActionLabel: `Apply ${Object.keys(input.changes).length} kernel parameters`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [ADVANCED_KEY, ['activity']]),
  );
}
