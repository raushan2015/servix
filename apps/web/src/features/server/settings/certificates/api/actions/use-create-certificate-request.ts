// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateRequest } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Make a private key and a signing request (CSR) on the host. */
export function useCreateCertificateRequest() {
  return useScopedMutation<{ commonName: string; san: string[]; organization?: string; country?: string; key: CertificateRequest['key'] }, CertificateRequest>(
    (serverId, input) =>
      serverAwareApi<CertificateRequest>(serverId, '/server/certificates/csr', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.commonName,
        remoteActionLabel: `Create CSR for ${input.commonName}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.certificates.requests]),
  );
}
