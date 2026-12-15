// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { jailToggleSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Switch a Fail2ban jail on or off. */
export function useSetJail() {
  return useScopedMutation<z.input<typeof jailToggleSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/security/jails', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.jail,
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} jail ${input.jail}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
