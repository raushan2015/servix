// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Replace the members of a group. */
export function useSetGroupMembers() {
  return useScopedMutation<z.input<typeof smbGroupSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/groups/members', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Update members of SMB group ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
