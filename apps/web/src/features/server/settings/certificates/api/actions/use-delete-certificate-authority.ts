// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Stop trusting an authority that was added on this server. */
export function useDeleteCertificateAuthority() {
  return useScopedMutation<{ id: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/certificates/authorities/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Remove CA ${input.id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.authorities]),
  );
}
