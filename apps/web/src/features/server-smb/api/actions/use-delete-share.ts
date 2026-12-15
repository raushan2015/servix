// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbShareNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Stop sharing a folder (files stay). */
export function useDeleteShare() {
  return useScopedMutation<z.input<typeof smbShareNameSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/shares/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete SMB share ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
