// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbUserCreateSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** New Samba user. */
export function useCreateSmbUser() {
  return useScopedMutation<z.input<typeof smbUserCreateSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/users', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create Samba user ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
