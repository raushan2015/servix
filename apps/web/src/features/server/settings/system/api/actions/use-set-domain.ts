// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { domainSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Domain name (FQDN). */
export function useSetDomain() {
  return useScopedMutation<z.input<typeof domainSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/domain', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.domain || 'domain',
        remoteActionLabel: `Set domain to ${input.domain || '(empty)'}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
