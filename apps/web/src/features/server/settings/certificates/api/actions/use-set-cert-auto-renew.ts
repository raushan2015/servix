// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Per-certificate auto-renew (Let's Encrypt: the renewal config on the host). */
export function useSetCertAutoRenew() {
  return useScopedMutation<{ id: string; enabled: boolean }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/certificates/auto', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.id,
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} auto-renew for ${input.id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.overview]),
  );
}
