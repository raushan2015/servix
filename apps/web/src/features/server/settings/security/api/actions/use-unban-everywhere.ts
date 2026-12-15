// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ipOnlySchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Lift a ban in every jail. */
export function useUnbanEverywhere() {
  return useScopedMutation<z.input<typeof ipOnlySchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/security/fail2ban/unban', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.ip,
        remoteActionLabel: `Unban IP ${input.ip}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
