// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Save a configuration file from a VPN provider or another server as a tunnel. */
export function useImportWireguardTunnel() {
  return useScopedMutation<{ name: string; config: string }, { name: string }>(
    (serverId, input) =>
      serverAwareApi<{ name: string }>(serverId, '/server/network/wireguard/import', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Import WireGuard tunnel ${input.name}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
