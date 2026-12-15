// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SftpSettings } from '@servix/types';
import type { sftpUserSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Make a user SFTP-only, or give normal access back. */
export function useSetSftpUser() {
  return useScopedMutation<z.input<typeof sftpUserSchema>, SftpSettings>(
    (serverId, input) =>
      serverAwareApi<SftpSettings>(serverId, '/server/remote-access/sftp/user', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.user,
        remoteActionLabel: `${input.on ? 'Restrict' : 'Restore'} SSH/SFTP access for ${input.user}`,
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
