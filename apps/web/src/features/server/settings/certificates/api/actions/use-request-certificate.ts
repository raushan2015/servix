// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Request a new certificate with certbot (runs as a background task on the host). */
export function useRequestCertificate() {
  return useScopedMutation<{ domains: string[]; email?: string; challenge: 'http-01' | 'dns-01' | 'tls-alpn-01' }, HostTask>(
    (serverId, input) =>
      serverAwareApi<HostTask>(serverId, '/server/certificates/request', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.domains[0] ?? 'certificate',
        remoteActionLabel: `Request certificate for ${input.domains.join(', ')}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.overview]),
  );
}
