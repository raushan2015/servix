// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbService } from '@servix/types';
import type { smbServiceSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Start, stop or restart Samba. */
export function useSmbService() {
  return useScopedMutation<z.input<typeof smbServiceSchema>, SmbService>(
    (serverId, input) =>
      serverAwareApi<SmbService>(serverId, '/server/smb/service', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: 'smbd',
        remoteActionLabel: `${input.action} Samba service`,
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
