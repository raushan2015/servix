// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { smbConfigSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Replace smb.conf (validated first). */
export function useImportSmbConfig() {
  return useScopedMutation<z.input<typeof smbConfigSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/smb/config', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'smb.conf',
        remoteActionLabel: 'Replace smb.conf configuration',
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
