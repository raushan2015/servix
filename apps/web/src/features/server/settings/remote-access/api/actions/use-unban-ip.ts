// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { unbanSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Lift a Fail2ban ban. */
export function useUnbanIp() {
  return useScopedMutation<z.input<typeof unbanSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/fail2ban/unban', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.ip,
        remoteActionLabel: `Unban IP ${input.ip}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
