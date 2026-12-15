// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { fail2banDefaultsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Fail2ban defaults for every jail. */
export function useSetFail2banDefaults() {
  return useScopedMutation<z.input<typeof fail2banDefaultsSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/security/fail2ban/defaults', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'fail2ban',
        remoteActionLabel: 'Update Fail2ban defaults',
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
