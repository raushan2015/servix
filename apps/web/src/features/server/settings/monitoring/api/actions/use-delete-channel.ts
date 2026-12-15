// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

export function useDeleteChannel() {
  return useScopedMutation<string, unknown>(
    (serverId, id) =>
      serverAwareApi(serverId, '/server/monitoring/channels/delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: `Delete notification channel ${id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.monitoring.overview]),
  );
}
