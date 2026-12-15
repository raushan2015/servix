// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { sshUserAccessSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Allow or deny SSH logins for a user. */
export function useSetSshUserAccess() {
  return useScopedMutation<z.input<typeof sshUserAccessSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/users/access', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.user,
        remoteActionLabel: `${input.allow ? 'Allow' : 'Deny'} SSH for ${input.user}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
