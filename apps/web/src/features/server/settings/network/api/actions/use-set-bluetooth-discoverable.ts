// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Let other devices find and pair with the server, or stop that. */
export function useSetBluetoothDiscoverable() {
  return useScopedMutation<{ on: boolean }, unknown>(
    (serverId, input) =>
      serverAwareApi<unknown>(serverId, '/server/network/bluetooth/discoverable', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'bluetooth',
        remoteActionLabel: `${input.on ? 'Enable' : 'Disable'} Bluetooth discoverability`,
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
