// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { ADVANCED_KEY } from '../queries';

/** Flush pending writes and drop the page cache. */
export function useDropCaches() {
  return useScopedMutation<Record<string, never>, { ok: true; freedBytes: number }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; freedBytes: number }>(serverId, '/server/settings/advanced/cache/clear', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'page-cache',
        remoteActionLabel: 'Drop Linux page cache',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [ADVANCED_KEY, ['activity']]),
  );
}
