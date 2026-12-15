// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** The configuration that was made for a device, to show or scan again. */
export function useWireguardPeerConfig() {
  return useScopedMutation<{ tunnel: string; publicKey: string }, { name: string; config: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string; config: string }>(serverId, '/server/network/wireguard/peer/config', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.tunnel,
        remoteActionLabel: `Reveal WireGuard peer config in ${input.tunnel}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
