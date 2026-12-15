// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateRemoteAccess } from '../invalidate';

/** Install Fail2ban (background task). */
export function useInstallFail2ban() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/remote-access/fail2ban/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'fail2ban',
        remoteActionLabel: 'Install Fail2ban',
      }),
    (qc, serverId) => invalidateRemoteAccess(qc, serverId),
  );
}
