// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { ADVANCED_KEY } from '../queries';

/** Set the transparent huge pages mode (until the next reboot). */
export function useSetThp() {
  return useScopedMutation<{ mode: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/settings/advanced/thp', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'transparent-huge-pages',
        remoteActionLabel: `Set Transparent Huge Pages to ${input.mode}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [ADVANCED_KEY, ['activity']]),
  );
}
