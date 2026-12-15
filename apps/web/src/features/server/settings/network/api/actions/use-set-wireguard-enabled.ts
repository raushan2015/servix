// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Start a tunnel with the server, or not. */
export function useSetWireguardEnabled() {
  return useScopedMutation<{ name: string; enabled: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wireguard/enabled', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.name,
        remoteActionLabel: `${input.enabled ? 'Enable' : 'Disable'} WireGuard tunnel ${input.name} on boot`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
