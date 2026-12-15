// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbDisconnectSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** End a client session. */
export function useDisconnectSession() {
  return useScopedMutation<z.input<typeof smbDisconnectSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/connections/disconnect', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `PID ${input.pid}`,
        remoteActionLabel: `Disconnect SMB session PID ${input.pid}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
