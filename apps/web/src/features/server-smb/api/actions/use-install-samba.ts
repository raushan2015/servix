// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbService } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Install Samba on the server (step-up). */
export function useInstallSamba() {
  return useScopedMutation<void, SmbService>(
    (serverId) =>
      serverAwareApi<SmbService>(serverId, '/server/smb/install', {
        method: 'POST',
        requiresStepUp: true,
        targetResource: 'samba',
        remoteActionLabel: 'Install Samba service',
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
