// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbShare } from '@servix/types';
import type { smbShareEnableSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Enable or disable a share. */
export function useSetShareEnabled() {
  return useScopedMutation<z.input<typeof smbShareEnableSchema>, SmbShare>(
    (serverId, input) =>
      serverAwareApi<SmbShare>(serverId, '/server/smb/shares/enable', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} SMB share ${input.name}`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
