// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** Reload the firewall rules. */
export function useReloadFirewall() {
  return useScopedMutation<void, { ok: true }>(
    (serverId) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/security/firewall/reload', {
        method: 'POST',
        body: '{}',
        targetResource: 'firewall',
        remoteActionLabel: 'Reload firewall',
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
