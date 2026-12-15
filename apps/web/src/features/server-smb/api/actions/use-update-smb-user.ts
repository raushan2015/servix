// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbUserUpdateSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Password, enabled state or groups of a Samba user. */
export function useUpdateSmbUser() {
  return useScopedMutation<z.input<typeof smbUserUpdateSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/users/update', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Update Samba user ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
