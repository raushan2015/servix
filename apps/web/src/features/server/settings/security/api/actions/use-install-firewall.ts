// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Install ufw or firewalld. */
export function useInstallFirewall() {
  return useScopedMutation<void, HostTask>(
    (serverId) =>
      serverAwareApi<HostTask>(serverId, '/server/security/firewall/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'firewall',
        remoteActionLabel: 'Install firewall package',
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
