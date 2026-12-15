// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshAuthorizedKey } from '@servix/types';
import type { sshKeySchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Add an authorized public key for a user. */
export function useAddSshKey() {
  return useScopedMutation<z.input<typeof sshKeySchema>, SshAuthorizedKey>(
    (serverId, input) =>
      serverAwareApi<SshAuthorizedKey>(serverId, '/server/remote-access/keys', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.user,
        remoteActionLabel: `Add SSH key for ${input.user}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
