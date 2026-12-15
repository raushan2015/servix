// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Install security updates. */
export function useInstallSecurityUpdates() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/security/updates/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'security-updates',
        remoteActionLabel: 'Install security updates',
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
