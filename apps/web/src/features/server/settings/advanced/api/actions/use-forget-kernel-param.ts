// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { ADVANCED_KEY } from '../queries';

/** Stop persisting one kernel parameter. */
export function useForgetKernelParam() {
  return useScopedMutation<{ key: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/settings/advanced/params/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.key,
        remoteActionLabel: `Forget sysctl parameter ${input.key}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [ADVANCED_KEY, ['activity']]),
  );
}
