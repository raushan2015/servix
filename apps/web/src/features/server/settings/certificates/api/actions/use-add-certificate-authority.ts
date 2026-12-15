// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Trust one more certificate authority on the host. */
export function useAddCertificateAuthority() {
  return useScopedMutation<{ name?: string; pem: string }, { ok: true; path: string }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; path: string }>(serverId, '/server/certificates/authorities', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name ?? 'trust-store',
        remoteActionLabel: `Trust certificate authority ${input.name ?? ''}`.trim(),
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.authorities]),
  );
}
