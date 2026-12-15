// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Remove one mapping from /etc/hosts. */
export function useDeleteHost() {
  return useScopedMutation<{ ip: string; hostname: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/dns/hosts/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.hostname,
        remoteActionLabel: `Delete host ${input.hostname}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'dns'], ['server', 'network']]),
  );
}
