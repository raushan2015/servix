// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Drop the host resolver's cached answers. */
export function useClearDnsCache() {
  return useScopedMutation<void, { ok: true; cleared: string }>(
    (serverId) =>
      serverAwareApi<{ ok: true; cleared: string }>(serverId, '/server/dns/cache/clear', {
        method: 'POST',
        requiresStepUp: true,
        targetResource: 'dns-cache',
        remoteActionLabel: 'Clear DNS cache',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'dns'], ['server', 'network']]),
  );
}
