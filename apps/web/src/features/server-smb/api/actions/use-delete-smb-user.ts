// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbUserDeleteSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Remove a Samba user. */
export function useDeleteSmbUser() {
  return useScopedMutation<z.input<typeof smbUserDeleteSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/users/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete Samba user ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
