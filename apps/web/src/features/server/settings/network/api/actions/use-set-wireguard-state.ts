// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Start or stop a tunnel. */
export function useSetWireguardState() {
  return useScopedMutation<{ name: string; up: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/wireguard/state', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `${input.up ? 'Start' : 'Stop'} WireGuard tunnel ${input.name}${input.up ? '' : ' (may disrupt tunnel connection)'}`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
