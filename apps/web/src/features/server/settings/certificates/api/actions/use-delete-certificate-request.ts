// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Delete a signing request and its private key from the host. */
export function useDeleteCertificateRequest() {
  return useScopedMutation<{ id: string }, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/certificates/csr/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Delete CSR ${input.id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.requests]),
  );
}
