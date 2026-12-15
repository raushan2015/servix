// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Disconnect Tailscale (the sign-in is kept). */
export function useDisconnectTailscale() {
  return useScopedMutation<Record<string, never>, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/tailscale/disconnect', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'tailscale',
        remoteActionLabel: 'Disconnect Tailscale (may disrupt remote connection if connected via Tailscale)',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
