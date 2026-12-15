// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Import a pasted PEM certificate onto the host. */
export function useImportCertificate() {
  return useScopedMutation<{ name?: string; pem: string }, { ok: true; path: string }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true; path: string }>(serverId, '/server/certificates/import', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name ?? 'certificate',
        remoteActionLabel: `Import certificate ${input.name ?? ''}`.trim(),
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.overview]),
  );
}
