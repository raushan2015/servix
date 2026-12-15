// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Enable/disable the certbot renewal timer (the host's real ACME automation). */
export function useSetAcmeEnabled() {
  return useScopedMutation<{ enabled: boolean }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/certificates/acme', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'acme',
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} ACME auto-renewal`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.overview]),
  );
}
