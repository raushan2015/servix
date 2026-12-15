// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetPending } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Delete every ufw rule and turn it off (rolled back unless confirmed). */
export function useResetFirewall() {
  return useScopedMutation<void, NetPending>(
    (serverId) =>
      serverAwareApi<NetPending>(serverId, '/server/security/firewall/reset', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'firewall',
        remoteActionLabel: 'Reset firewall',
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
