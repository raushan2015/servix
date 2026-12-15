// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { sshSessionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** End an SSH session. */
export function useTerminateSshSession() {
  return useScopedMutation<z.input<typeof sshSessionSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/sessions/terminate', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `pid ${input.pid}`,
        remoteActionLabel: `Terminate SSH session ${input.pid}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
