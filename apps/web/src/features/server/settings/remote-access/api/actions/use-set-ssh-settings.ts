// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshConfig } from '@servix/types';
import type { sshSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Port, listen address and authentication settings. */
export function useSetSshSettings() {
  return useScopedMutation<z.input<typeof sshSettingsSchema>, SshConfig | null>(
    (serverId, input) =>
      serverAwareApi<SshConfig | null>(serverId, '/server/remote-access/settings', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'sshd',
        remoteActionLabel: 'Update SSH settings',
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
