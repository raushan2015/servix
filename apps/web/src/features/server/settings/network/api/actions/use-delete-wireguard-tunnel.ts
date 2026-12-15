// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Stop a tunnel and remove it with its keys and devices. */
export function useDeleteWireguardTunnel() {
  return useScopedMutation<{ name: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wireguard/delete', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Delete WireGuard tunnel ${input.name} (may disrupt tunnel peers)`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
