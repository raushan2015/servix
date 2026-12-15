// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Create a tunnel other devices connect to, and start it. */
export function useCreateWireguardTunnel() {
  return useScopedMutation<{ name: string; address: string; listenPort: number; nat: boolean }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/network/wireguard/create', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Create WireGuard tunnel ${input.name}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
