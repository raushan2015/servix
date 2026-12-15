// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Delete a Let's Encrypt or imported certificate from the host. */
export function useDeleteCertificate() {
  return useScopedMutation<{ id: string }, HostTask | { ok: true }>(
    (serverId, input) =>
      serverAwareApi<HostTask | { ok: true }>(serverId, '/server/certificates/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Delete certificate ${input.id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.overview]),
  );
}
