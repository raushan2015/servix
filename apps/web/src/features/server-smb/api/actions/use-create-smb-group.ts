// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** New group for share access. */
export function useCreateSmbGroup() {
  return useScopedMutation<z.input<typeof smbGroupSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/groups', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `Create SMB group ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
