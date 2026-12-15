// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbShareNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Set folder permissions to match the share. */
export function useFixSharePermissions() {
  return useScopedMutation<z.input<typeof smbShareNameSchema>, { result: string }>(
    (serverId, input) =>
      serverAwareApi<{ result: string }>(serverId, '/server/smb/shares/permissions', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Apply folder permissions for SMB share ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
