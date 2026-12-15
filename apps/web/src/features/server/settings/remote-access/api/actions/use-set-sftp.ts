// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SftpSettings } from '@servix/types';
import type { sftpSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** SFTP on/off, chroot, write access and session limit. */
export function useSetSftp() {
  return useScopedMutation<z.input<typeof sftpSettingsSchema>, SftpSettings>(
    (serverId, input) =>
      serverAwareApi<SftpSettings>(serverId, '/server/remote-access/sftp', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'sftp',
        remoteActionLabel: 'Update SFTP settings',
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
