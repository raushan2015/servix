// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Connect Tailscale; a server that is not signed in gets a sign-in page back, or is signed in with an auth key. */
export function useConnectTailscale() {
  return useScopedMutation<{ authKey?: string }, { authUrl: string | null }>(
    (serverId, input) =>
      serverAwareApi<{ authUrl: string | null }>(serverId, '/server/network/tailscale/connect', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'tailscale',
        remoteActionLabel: 'Connect Tailscale',
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
