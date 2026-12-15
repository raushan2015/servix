// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Add a device to a tunnel; returns the configuration for the device. */
export function useAddWireguardPeer() {
  return useScopedMutation<{ tunnel: string; name: string; endpoint: string; allowed: 'all' | 'tunnel'; dns?: string }, { publicKey: string; name: string; config: string }>(
    (serverId, input) =>
      serverAwareApi<{ publicKey: string; name: string; config: string }>(serverId, '/server/network/wireguard/peer/add', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: `${input.tunnel}:${input.name}`,
        remoteActionLabel: `Add WireGuard peer ${input.name} to ${input.tunnel}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
