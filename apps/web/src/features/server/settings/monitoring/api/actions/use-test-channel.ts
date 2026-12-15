// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Real connectivity test: the agent fetches the configured webhook URL. */
export function useTestChannel() {
  return useScopedMutation<string, { ok: boolean; ms: number; message: string }>(
    (serverId, id) =>
      serverAwareApi<{ ok: boolean; ms: number; message: string }>(serverId, '/server/monitoring/channels/test', {
        method: 'POST',
        body: JSON.stringify({ id }),
        targetResource: id,
        remoteActionLabel: `Test notification channel ${id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.monitoring.overview]),
  );
}
