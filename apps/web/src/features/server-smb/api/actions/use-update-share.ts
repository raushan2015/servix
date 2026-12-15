// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbShare } from '@servix/types';
import type { smbShareSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Change (or rename) a share. */
export function useUpdateShare() {
  return useScopedMutation<z.input<typeof smbShareSchema>, SmbShare>(
    (serverId, input) =>
      serverAwareApi<SmbShare>(serverId, '/server/smb/shares/update', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Update SMB share ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
