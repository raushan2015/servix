// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Put sshd_config back as it was before Servix changed it. */
export function useResetSshConfig() {
  return useScopedMutation<void, { ok: true }>(
    (serverId) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/remote-access/reset', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'sshd_config',
        remoteActionLabel: 'Reset SSH configuration',
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
