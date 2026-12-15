// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Renew a certificate with its real issuer (certbot / tailscale). Returns the background task. */
export function useRenewCertificate() {
  return useScopedMutation<{ id: string }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/certificates/renew', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.id,
        remoteActionLabel: `Renew certificate ${input.id}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.overview]),
  );
}
