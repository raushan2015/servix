// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbShare } from '@servix/types';
import type { smbShareSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** New SMB share. */
export function useCreateShare() {
  return useScopedMutation<z.input<typeof smbShareSchema>, SmbShare>(
    (serverId, input) =>
      serverAwareApi<SmbShare>(serverId, '/server/smb/shares', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create SMB share ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
