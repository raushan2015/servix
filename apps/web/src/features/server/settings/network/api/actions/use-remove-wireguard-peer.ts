// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Take a device out of a tunnel: it is cut off at once. */
export function useRemoveWireguardPeer() {
  return useScopedMutation<{ tunnel: string; publicKey: string; name?: string }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wireguard/peer/remove', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: `${input.tunnel}:${input.name ?? input.publicKey}`,
        remoteActionLabel: `Remove WireGuard peer ${input.name ?? input.publicKey} from ${input.tunnel}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
