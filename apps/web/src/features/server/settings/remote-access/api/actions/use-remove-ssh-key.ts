// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { sshKeyRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Remove an authorized key. */
export function useRemoveSshKey() {
  return useScopedMutation<z.input<typeof sshKeyRemoveSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/keys/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.user}:${input.fingerprint}`,
        remoteActionLabel: `Remove SSH key for ${input.user}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
