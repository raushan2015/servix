// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { banSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Ban an address by hand. */
export function useBanIp() {
  return useScopedMutation<z.input<typeof banSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/security/fail2ban/ban', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.ip,
        remoteActionLabel: `Ban IP ${input.ip}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
