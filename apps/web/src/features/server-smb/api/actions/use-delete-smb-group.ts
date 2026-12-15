// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbGroupNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Delete a group Servix created. */
export function useDeleteSmbGroup() {
  return useScopedMutation<z.input<typeof smbGroupNameSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/groups/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete SMB group ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
