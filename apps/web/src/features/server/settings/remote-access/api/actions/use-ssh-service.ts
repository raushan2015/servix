// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshServiceStatus } from '@servix/types';
import type { sshServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Start, stop, restart, enable or disable the SSH server. */
export function useSshService() {
  return useScopedMutation<z.input<typeof sshServiceSchema>, SshServiceStatus>(
    (serverId, input) =>
      serverAwareApi<SshServiceStatus>(serverId, '/server/remote-access/service', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'sshd',
        remoteActionLabel: `${input.action} SSH service`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
